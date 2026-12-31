"""Lots 5 et 8 : documents, du contexte au brouillon validé, sur les modèles généraux YAML."""

from datetime import date

import pytest
from sqlalchemy import select, update

from app.core import ai
from app.core.errors import RuleError
from app.models import AuditLog, Commission, Document, GeneralModel, Mandate, Organisation, StoredFile
from app.models.answers import clean_answer, shown
from app.models.document import DocumentSection, DocumentVersion, Signature
from tests.test_auth import messages, user
from tests.test_configuration import docx, send_file

# Réponses obligatoires du document de projet (app/seeders/general_models/document_projet.yaml).
DPJ_ANSWERS = {
    "DP-02": "Lancer un appel aux habitants, aménager six bacs de culture, puis animer un atelier de jardinage par mois.",
    "DP-03": "40 habitants du quartier",
    "DP-04": "Cotonou, Akpakpa",
    "DP-05": "De mars à juin 2027",
    "DP-07": "Le quartier manque d'espaces verts partagés et ses habitants se rencontrent peu entre eux.",
    "DP-08": "Créer un lieu de rencontre vert",
    "DP-09": [{"indicateur": "Bacs installés", "valeur_prevue": "6"}],
    "DP-10": [{"poste": "Bois", "montant_prevu": "150000"}, {"poste": "Terreau", "montant_prevu": "50000"}],
    "DP-11": "200000",
}
RMC_ANSWERS = {
    "RC-02": "La soirée de collecte a réuni 32 participants et recueilli 250 000 FCFA.",
    "RC-04": "Aucune",
    "RC-05": "Aucune",
}


@pytest.fixture
def sg(new_client):
    client = new_client()
    assert client.login("camille").status_code == 200
    return client


@pytest.fixture
def templates(sg):
    """Gabarits actifs DPJ, RMC et RPJ (un Word qui ne contient que {{corps}})."""
    file_id = send_file(sg, "/api/templates/files", docx(), "gabarit.docx").json()["fileId"]
    for document_type in ("DPJ", "RMC", "RPJ"):
        body = {"documentType": document_type, "title": f"Gabarit {document_type}", "fileId": file_id}
        assert sg.post("/api/templates", json=body).status_code == 201


@pytest.fixture
def lina(new_client):
    client = new_client()
    assert client.login("lina").status_code == 200
    return client


@pytest.fixture
def yanis(new_client):
    client = new_client()
    assert client.login("yanis").status_code == 200
    return client


@pytest.fixture
def nora(new_client):
    client = new_client()
    assert client.login("nora@nexus.test").status_code == 200
    return client


def new_dpj(client, title="Jardins ouverts"):
    response = client.post("/api/documents", json={"type": "DPJ", "title": title, "plannedDate": "2027-03-01"})
    assert response.status_code == 201, response.text
    return response.json()


def answer(client, document_id, values: dict):
    payload = {"answers": [{"code": code, "value": value} for code, value in values.items()]}
    response = client.put(f"/api/documents/{document_id}/answers", json=payload)
    assert response.status_code == 200, response.text
    return response.json()


def values_of(document) -> dict:
    return {q["code"]: q["value"] for q in document["questions"]}


def commission_id(db, name):
    mandate = db.scalars(select(Mandate).where(Mandate.is_active)).one()
    return db.scalars(select(Commission).where(Commission.mandate_id == mandate.id, Commission.name == name)).one().id


def issues(response) -> dict:
    return {".".join(map(str, issue["loc"][1:])): issue["msg"] for issue in response.json()["detail"]}


# ── Création ──


def test_rights(new_client, templates, lina, db):
    anonymous = new_client()
    assert anonymous.get("/api/documents").status_code == 401
    assert anonymous.post("/api/documents", json={"type": "DPJ", "title": "x"}).status_code == 401
    maya = new_client()
    maya.login("maya")
    # Simple membre : ni projet ni rapport mensuel.
    for body in ({"type": "DPJ", "title": "x"}, {"type": "RMC", "commissionId": 1, "periodMonth": "2026-11"}):
        response = maya.post("/api/documents", json=body)
        assert (response.status_code, response.json()["code"]) == (403, "forbidden")
    pro = lina.post("/api/documents", json={"type": "PRO"})
    assert messages(pro) == {"documentType": "La procuration se génère sans être enregistrée."}
    admin = new_client()
    admin.post("/api/auth/login", json={"email": "nora@nexus.test", "password": "Nexus2026!"})
    assert admin.get("/api/documents").status_code == 403


def test_create_dpj(lina, templates, db):
    document = new_dpj(lina)
    assert document["type"] == "DPJ" and document["status"] == "draft" and document["version"] == 1
    assert document["plannedDate"] == "2027-03-01"
    assert document["template"]["title"] == "Gabarit DPJ"
    assert document["model"] | {"id": None} == {"id": None, "documentType": "DPJ", "version": 1, "title": "Document de projet"}
    assert [q["code"] for q in document["questions"]] == [f"DP-{n:02d}" for n in range(1, 15)]
    # Le titre du projet répond d'office à la question qui le porte (`project_title`).
    assert values_of(document)["DP-01"] == "Jardins ouverts"
    assert sum(v is not None for v in values_of(document).values()) == 1
    first = document["questions"][0]
    assert first | {"help": None} == {
        "code": "DP-01", "text": "Quel est le titre du projet ?", "help": None, "section": "Résumé",
        "answerType": "text_short", "required": True, "minChars": 3, "columns": [], "prefilled": False,
        "value": "Jardins ouverts",
    }
    table = next(q for q in document["questions"] if q["code"] == "DP-10")
    assert table["answerType"] == "table"
    assert table["columns"] == [
        {"code": "poste", "label": "Poste de dépense", "type": "text"},
        {"code": "montant_prevu", "label": "Montant prévu (FCFA)", "type": "number"},
    ]
    assert document["sections"] == [] and document["canDelete"]
    assert document["mandate"]["name"] == "2026"
    assert lina.post("/api/documents", json={"type": "DPJ"}).status_code == 422
    other = lina.post("/api/documents", json={"type": "DPJ", "title": "x", "commissionId": 999999})
    assert messages(other) == {"commissionId": "Choisissez une commission du mandat actif."}
    assert len(db.scalars(select(AuditLog).where(AuditLog.action == "document.created")).all()) == 1


SMALL_DPJ = """
document_type: document_projet
sections:
  - {code: resume, numbering: "I", title: "Résumé", required: true, max_words: 50}
questions:
  - {code: DP-01, text: "Titre ?", answer_type: text_short, required: true, feeds: [resume], project_title: true}
"""


def test_model_and_template_are_frozen(lina, sg, nora, templates):
    document = new_dpj(lina)
    # Le Super Admin publie une version 2 du modèle, le SG une version 2 du gabarit.
    assert send_file(nora, "/api/admin/models", SMALL_DPJ.encode(), "dpj.yaml").status_code == 201
    sg.post("/api/templates", json={"documentType": "DPJ", "title": "Nouveau gabarit"})
    again = lina.get(f"/api/documents/{document['id']}").json()
    assert again["model"]["version"] == 1 and len(again["questions"]) == 14
    assert again["template"]["version"] == 1
    newer = new_dpj(lina, "Autre")
    assert newer["model"]["version"] == 2 and [q["code"] for q in newer["questions"]] == ["DP-01"]
    assert newer["template"]["version"] == 2
    assert {v["modelVersion"] for v in again["versions"]} == {1}


def test_create_refused_without_template_model_or_onboarding(lina, sg, db):
    missing = lina.post("/api/documents", json={"type": "DPJ", "title": "x"})
    assert (missing.status_code, missing.json()["code"]) == (409, "template_missing")
    db.execute(update(GeneralModel).where(GeneralModel.document_type == "DPJ").values(is_active=False))
    db.commit()
    no_model = lina.post("/api/documents", json={"type": "DPJ", "title": "x"})
    assert (no_model.status_code, no_model.json()["code"]) == (409, "model_missing")
    organisation = db.scalars(select(Organisation)).first()
    organisation.onboarding_completed_at = None
    db.commit()
    blocked = lina.post("/api/documents", json={"type": "DPJ", "title": "x"})
    assert (blocked.status_code, blocked.json()["code"]) == (409, "onboarding_incomplete")


def test_monthly_report(yanis, templates, db, new_client):
    communication = commission_id(db, "Communication et Marketing")
    created = yanis.post("/api/documents", json={"type": "RMC", "commissionId": communication, "periodMonth": "2026-11"})
    assert created.status_code == 201
    body = created.json()
    assert body["title"] == "Communication et Marketing · novembre 2026"
    assert body["periodMonth"] == "2026-11" and body["commission"]["name"] == "Communication et Marketing"
    assert [q["code"] for q in body["questions"]] == [f"RC-0{n}" for n in range(1, 7)]

    # Un seul rapport par commission et par mois.
    again = yanis.post("/api/documents", json={"type": "RMC", "commissionId": communication, "periodMonth": "2026-11"})
    assert (again.status_code, again.json()["code"]) == (409, "report_exists")
    assert "novembre 2026" in again.json()["detail"]
    # Seulement ses commissions, pas un mois futur.
    finances = yanis.post("/api/documents", json={"type": "RMC", "commissionId": commission_id(db, "Finances"), "periodMonth": "2026-11"})
    assert messages(finances) == {"commissionId": "Choisissez une des commissions dont vous êtes l'officier."}
    future = yanis.post("/api/documents", json={"type": "RMC", "commissionId": communication, "periodMonth": "2099-01"})
    assert messages(future) == {"periodMonth": "Ce mois n'a pas encore commencé."}
    bad = yanis.post("/api/documents", json={"type": "RMC", "commissionId": communication, "periodMonth": "2026-13"})
    assert bad.status_code == 422


def test_project_report_is_prefilled(lina, yanis, templates, db):
    project = new_dpj(lina)
    answer(lina, project["id"], DPJ_ANSWERS)
    report = lina.post("/api/documents", json={"type": "RPJ", "projectId": project["id"], "periodLabel": "Automne 2026"})
    assert report.status_code == 201
    body = report.json()
    assert body["title"] == "Bilan · Jardins ouverts"
    assert body["project"] == {"id": project["id"], "title": "Jardins ouverts"}
    values = values_of(body)
    # Repris du document de projet (`prefill_from`) : titre, lieu, période, public, actions…
    assert values["RP-01"] == "Jardins ouverts" and values["RP-02"] == "Cotonou, Akpakpa"
    assert values["RP-04"] == "40 habitants du quartier" and values["RP-11"] == "200000"
    # … et les tableaux, colonnes communes seulement.
    assert values["RP-07"] == [{"indicateur": "Bacs installés", "valeur_prevue": "6", "valeur_realisee": "", "observation": ""}]
    assert values["RP-10"][1] == {"poste": "Terreau", "montant_prevu": "50000", "montant_reel": ""}
    assert values["RP-09"] is None and values["RP-12"] is None
    assert next(q for q in body["questions"] if q["code"] == "RP-02")["prefilled"]
    # Corriger le titre du projet renomme le rapport.
    renamed = answer(lina, body["id"], {"RP-01": "Jardins ouverts d'Akpakpa"})
    assert renamed["title"] == "Bilan · Jardins ouverts d'Akpakpa"

    assert lina.get("/api/documents/projects").json() == [{"id": project["id"], "title": "Jardins ouverts"}]
    refused = lina.post("/api/documents", json={"type": "RPJ", "projectId": body["id"]})
    assert messages(refused) == {"projectId": "Choisissez un de vos documents de projet."}
    # Le projet ne se supprime pas tant qu'un rapport porte dessus.
    blocked = lina.delete(f"/api/documents/{project['id']}")
    assert (blocked.status_code, blocked.json()["code"]) == (409, "document_in_use")


# ── Liste et accès ──


def test_list_and_access(lina, sg, templates, new_client):
    first = new_dpj(lina, "Jardins ouverts")
    second = new_dpj(lina, "Atelier vélo")
    listing = lina.get("/api/documents").json()
    assert [d["id"] for d in listing] == [second["id"], first["id"]]  # le plus récent d'abord
    assert listing[0] | {"updatedAt": None} == {
        "id": second["id"], "type": "DPJ", "title": "Atelier vélo", "version": 1,
        "status": "draft", "reference": None, "updatedAt": None,
    }
    answer(lina, first["id"], {"DP-03": "Les voisins"})
    assert lina.get("/api/documents").json()[0]["id"] == first["id"]  # modifié : remonte en tête
    # Le titre du projet change avec sa réponse.
    answer(lina, first["id"], {"DP-01": "Jardins du quartier"})
    assert lina.get("/api/documents").json()[0]["title"] == "Jardins du quartier"
    assert [d["title"] for d in lina.get("/api/documents", params={"search": "vélo"}).json()] == ["Atelier vélo"]
    assert lina.get("/api/documents", params={"type": "RMC"}).json() == []
    # Les brouillons sont privés, même pour le SG.
    assert sg.get("/api/documents").json() == []
    hidden = sg.get(f"/api/documents/{first['id']}")
    assert (hidden.status_code, hidden.json()["code"]) == (404, "document_not_found")
    assert sg.put(f"/api/documents/{first['id']}/answers", json={"answers": []}).status_code == 404
    assert lina.get("/api/documents/999999").status_code == 404


def test_active_templates_for_members(new_client, templates):
    maya = new_client()
    maya.login("maya")
    summaries = maya.get("/api/documents/templates").json()
    assert [(t["documentType"], t["modelVersion"]) for t in summaries] == [("DPJ", 1), ("RMC", 1), ("RPJ", 1)]


# ── Questionnaire ──


def test_answers(lina, templates):
    document = new_dpj(lina)
    url = f"/api/documents/{document['id']}/answers"
    saved = answer(lina, document["id"], {
        "DP-02": "  Un jardin partagé.\r\nAvec des bacs.  ",
        "DP-11": "150 000",
        "DP-09": [
            {"indicateur": " Bacs ", "valeur_prevue": "6"},
            {"indicateur": "", "valeur_prevue": ""},  # ligne vide : retirée
        ],
    })
    values = values_of(saved)
    assert values["DP-02"] == "Un jardin partagé.\nAvec des bacs."
    assert values["DP-11"] == "150 000"
    assert values["DP-09"] == [{"indicateur": "Bacs", "valeur_prevue": "6"}]
    # Les réponses non envoyées restent ; une réponse vide est effacée (tableau vide compris).
    cleared = values_of(answer(lina, document["id"], {"DP-11": "", "DP-09": []}))
    assert cleared["DP-02"] == "Un jardin partagé.\nAvec des bacs."
    assert cleared["DP-11"] is None and cleared["DP-09"] is None

    refusals = [
        ({"code": "inconnue", "value": "x"}, "answers.0.code", "Cette question n'existe pas dans ce modèle."),
        ({"code": "DP-11", "value": "beaucoup"}, "answers.0.value", "Saisissez un nombre."),
        ({"code": "DP-03", "value": "deux\nlignes"}, "answers.0.value", "Réponse sur une seule ligne."),
        ({"code": "DP-03", "value": "x" * 501}, "answers.0.value", "500 caractères au plus."),
        ({"code": "DP-03", "value": [{"x": "y"}]}, "answers.0.value", "Réponse attendue sous forme de texte."),
        ({"code": "DP-09", "value": "texte"}, "answers.0.value", "Réponse attendue sous forme de tableau."),
        ({"code": "DP-09", "value": [{"inconnue": "x"}]}, "answers.0.value.0", "Cette ligne ne correspond pas aux colonnes du tableau."),
        ({"code": "DP-09", "value": [{"indicateur": "Bacs", "valeur_prevue": "six"}]}, "answers.0.value.0.valeur_prevue", "Saisissez un nombre."),
        ({"code": "DP-09", "value": [{"indicateur": "x"}] * 51}, "answers.0.value", "50 lignes au plus."),
    ]
    for item, field, message in refusals:
        response = lina.put(url, json={"answers": [item]})
        assert response.status_code == 422, item
        assert issues(response) == {field: message}, item


def test_answer_types():
    date_question = {"code": "D", "answer_type": "date", "columns": []}
    time_question = {"code": "H", "answer_type": "time", "columns": []}
    assert clean_answer(date_question, "2027-03-01", "f") == "2027-03-01"
    assert shown(date_question, "2027-03-01") == "1 mars 2027"
    assert clean_answer(time_question, "9h", "f") == "09:00"
    assert clean_answer(time_question, "15:30", "f") == "15:30"
    assert shown(time_question, "15:30") == "15 h 30" and shown(time_question, "09:00") == "9 h"
    for question, bad in ((date_question, "31/02/2027"), (time_question, "25:00")):
        with pytest.raises(RuleError):
            clean_answer(question, bad, "f")
    table = {"code": "T", "answer_type": "table", "columns": [
        {"code": "quoi", "label": "Activité", "type": "text"}, {"code": "quand", "label": "Date", "type": "date"},
    ]}
    rows = clean_answer(table, [{"quoi": "Réunion", "quand": "2026-10-21"}], "f")
    assert shown(table, rows) == "- Activité : Réunion ; Date : 21 octobre 2026"


# ── Brouillon rédigé par l'IA ──


def test_draft_needs_the_required_answers(lina, templates, ai_writer):
    document = new_dpj(lina)
    refused = lina.post(f"/api/documents/{document['id']}/draft")
    assert refused.status_code == 422
    assert set(issues(refused)) == {f"answers.{code}" for code in DPJ_ANSWERS}
    answer(lina, document["id"], DPJ_ANSWERS | {"DP-02": "Trop court."})
    short = lina.post(f"/api/documents/{document['id']}/draft")
    assert issues(short) == {"answers.DP-02": "80 caractères au minimum."}
    assert ai_writer.calls == []


def test_draft_by_ai(lina, templates, ai_writer):
    document = new_dpj(lina)
    answer(lina, document["id"], DPJ_ANSWERS)
    drafted = lina.post(f"/api/documents/{document['id']}/draft")
    assert drafted.status_code == 200, drafted.text
    sections = drafted.json()["sections"]
    # Les rubriques facultatives sans réponse (Équipe projet, Risques) sont omises.
    assert [s["title"] for s in sections] == [
        "I. Résumé", "II. Contexte et justification", "III. Objectifs et résultats attendus",
        "IV. Déroulement prévu", "V. Budget prévisionnel",
    ]
    assert sections[0] | {"tables": None} == {
        "position": 0, "code": "resume", "title": "I. Résumé", "body": "Texte de resume.",
        "edited": False, "style": "normal", "tables": None,
    }
    # Les tableaux sont recopiés des réponses, après le texte de leur rubrique.
    assert sections[2]["tables"] == [{"columns": ["Indicateur", "Valeur prévue"], "numeric": [False, True], "rows": [["Bacs installés", "6"]]}]
    assert [t["rows"] for t in sections[4]["tables"]] == [[["Bois", "150000"], ["Terreau", "50000"]]]

    # Un seul appel, avec les consignes du modèle et les réponses de l'auteur.
    [(system, prompt, schema)] = ai_writer.calls
    assert schema["required"] == ["resume", "contexte", "objectifs", "deroulement", "budget"]
    assert schema["additionalProperties"] is False
    assert "impersonnel" in system and "N'invente" in system
    assert "Organisation : JCI Cotonou Etoile" in prompt and "Fonction : Directeur de projet" in prompt
    assert "Longueur maximale : 90 mots" in prompt
    assert "Cotonou, Akpakpa" in prompt and "Poste de dépense : Bois ; Montant prévu (FCFA) : 150000" in prompt


def test_draft_keeps_author_corrections(lina, templates, ai_writer):
    document = new_dpj(lina)
    base = f"/api/documents/{document['id']}"
    answer(lina, document["id"], DPJ_ANSWERS)
    lina.post(f"{base}/draft")

    # L'auteur corrige le résumé ; un titre envoyé est ignoré (verrouillé).
    corrected = lina.put(f"{base}/sections", json={"sections": [{"position": 0, "body": "Mon résumé.\r\nÀ moi.", "title": "Autre"}]})
    assert corrected.status_code == 200
    first = corrected.json()["sections"][0]
    assert (first["title"], first["body"], first["edited"]) == ("I. Résumé", "Mon résumé.\nÀ moi.", True)

    # Nouvelle rédaction, avec une rubrique facultative en plus : le résumé corrigé ne bouge pas,
    # l'IA ne réécrit que le reste.
    answer(lina, document["id"], {"DP-13": [{"role": "Secrétaire", "nom": "Presca SETAGNIN"}]})
    ai_writer.prefix = "Nouveau"
    redrafted = lina.post(f"{base}/draft").json()["sections"]
    assert ai_writer.calls[-1][2]["required"] == ["contexte", "objectifs", "deroulement", "budget", "equipe"]
    assert redrafted[0]["body"] == "Mon résumé.\nÀ moi."
    assert [s["body"] for s in redrafted[1:]] == [f"Nouveau {c}." for c in ("contexte", "objectifs", "deroulement", "budget", "equipe")]
    assert [s["position"] for s in redrafted] == list(range(6))

    # Tout est corrigé : pas d'appel à l'IA.
    lina.put(f"{base}/sections", json={"sections": [{"position": n, "body": f"À moi {n}."} for n in range(6)]})
    calls = len(ai_writer.calls)
    assert lina.post(f"{base}/draft").status_code == 200 and len(ai_writer.calls) == calls

    missing = lina.put(f"{base}/sections", json={"sections": [{"position": 9, "body": "x"}]})
    assert messages(missing) == {"position": "Cette partie n'existe pas."}


def test_monthly_report_sections(yanis, templates, db, ai_writer):
    communication = commission_id(db, "Communication et Marketing")
    report = yanis.post("/api/documents", json={"type": "RMC", "commissionId": communication, "periodMonth": "2026-11"}).json()
    answer(yanis, report["id"], RMC_ANSWERS)
    sections = yanis.post(f"/api/documents/{report['id']}/draft").json()["sections"]
    # Sans liste des membres, la rubrique « Membres » (tableau seul) est omise.
    assert [s["code"] for s in sections] == ["essentiel", "activites", "difficultes", "demandes", "previsions"]
    assert next(s for s in sections if s["code"] == "demandes")["style"] == "list"
    prompt = ai_writer.calls[0][1]
    assert "Fonction : Responsable · Communication et Marketing" in prompt and "Période : novembre 2026" in prompt

    answer(yanis, report["id"], {"RC-01": [{"nom": "KOFFI Aïcha", "fonction": "Vice-présidente"}]})
    sections = yanis.post(f"/api/documents/{report['id']}/draft").json()["sections"]
    members = sections[0]
    assert (members["code"], members["title"], members["body"]) == ("membres", "Membres de la commission", "")
    assert members["tables"][0]["rows"] == [["KOFFI Aïcha", "Vice-présidente"]]
    # La rubrique sans texte n'est jamais demandée à l'IA.
    assert "membres" not in ai_writer.calls[-1][2]["required"]


def test_ai_unavailable(lina, templates, ai_writer):
    document = new_dpj(lina)
    answer(lina, document["id"], DPJ_ANSWERS)
    for reason, words in (("unavailable", "indisponible"), ("not_configured", "pas configurée"), ("refused", "refusée")):
        ai_writer.error = reason
        response = lina.post(f"/api/documents/{document['id']}/draft")
        assert (response.status_code, response.json()["code"]) == (503, "ai_unavailable")
        assert words in response.json()["detail"]
    assert lina.get(f"/api/documents/{document['id']}").json()["sections"] == []


def test_real_ai_needs_a_key(ai_writer):
    with pytest.raises(ai.AiUnavailable) as error:
        ai_writer.original("système", "message", {"type": "object"})
    assert error.value.reason == "not_configured"


def test_sections_need_a_draft(lina, templates):
    document = new_dpj(lina)
    response = lina.put(f"/api/documents/{document['id']}/sections", json={"sections": [{"position": 0, "body": "x"}]})
    assert (response.status_code, response.json()["code"]) == (409, "draft_missing")
    early = lina.post(f"/api/documents/{document['id']}/validate")
    assert (early.status_code, early.json()["code"]) == (409, "draft_missing")


def test_dpj_from_draft_to_ready(lina, templates, db):
    """Critère de fin du lot 5 : un DPJ passe de draft à ready."""
    document = new_dpj(lina)
    base = f"/api/documents/{document['id']}"
    answer(lina, document["id"], DPJ_ANSWERS)
    lina.post(f"{base}/draft")

    ready = lina.post(f"{base}/validate")
    assert ready.status_code == 200
    assert ready.json()["status"] == "ready" and ready.json()["draftValidatedAt"] is not None
    assert lina.get("/api/documents").json()[0]["status"] == "ready"
    # Texte figé : ni réponses, ni texte, ni nouvelle rédaction.
    for method, url, body in [
        ("PUT", f"{base}/answers", {"answers": [{"code": "DP-03", "value": "x"}]}),
        ("PUT", f"{base}/sections", {"sections": [{"position": 0, "body": "x"}]}),
        ("POST", f"{base}/draft", None),
        ("POST", f"{base}/validate", None),
    ]:
        response = lina.request(method, url, json=body)
        assert (response.status_code, response.json()["code"]) == (409, "document_locked")

    reopened = lina.post(f"{base}/reopen").json()
    assert reopened["status"] == "draft" and reopened["draftValidatedAt"] is None
    assert lina.post(f"{base}/reopen").status_code == 200  # déjà en brouillon : rien ne change
    actions = [a.action for a in db.scalars(select(AuditLog).where(AuditLog.action.like("document.%")).order_by(AuditLog.id))]
    assert actions == ["document.created", "document.draft_validated", "document.reopened"]


# ── Suppression ──


def test_delete_own_draft(lina, templates, db):
    document = new_dpj(lina)
    base = f"/api/documents/{document['id']}"
    answer(lina, document["id"], DPJ_ANSWERS)
    lina.post(f"{base}/draft")
    assert lina.delete(base).status_code == 204
    assert db.get(Document, document["id"]) is None
    assert db.scalars(select(DocumentSection)).all() == []
    assert lina.get(base).status_code == 404


def test_signed_document_cannot_be_deleted(lina, templates, db):
    document = new_dpj(lina)
    version = db.scalars(select(DocumentVersion).where(DocumentVersion.document_id == document["id"])).one()
    stored = db.scalars(select(StoredFile)).first()  # le fichier du gabarit suffit ici
    db.add(Signature(
        version_id=version.id, signer_id=user(db, "lina").id, signer_name="Lina Moreau", signer_role="DP",
        signature_image_file_id=stored.id, verification_code="ABCD-1234", document_file_id=stored.id,
        file_sha256="0" * 64,
    ))
    db.commit()
    refused = lina.delete(f"/api/documents/{document['id']}")
    assert (refused.status_code, refused.json()["code"]) == (409, "document_signed")
    assert lina.get(f"/api/documents/{document['id']}").json()["canDelete"] is False


def test_period_month_is_first_day(yanis, templates, db):
    communication = commission_id(db, "Communication et Marketing")
    created = yanis.post("/api/documents", json={"type": "RMC", "commissionId": communication, "periodMonth": "2026-10"})
    assert db.get(Document, created.json()["id"]).period_month == date(2026, 10, 1)
