"""Lot 5 : documents, du contexte au brouillon validé."""

from datetime import date

import pytest
from sqlalchemy import select

from app.models import AuditLog, Commission, Document, Mandate, Organisation, StoredFile
from app.models.document import DocumentSection, DocumentVersion, Signature
from app.models.documents import compose, roman
from app.models.enums import AnswerType
from app.models.template import TemplateQuestion
from tests.test_auth import messages, user
from tests.test_configuration import docx, send_file

QUESTIONS = [
    {"section": "Présentation", "key": "idee", "label": "Quelle est l'idée ?", "answerType": "long", "required": True},
    {"section": "Présentation", "key": "public", "label": "Pour qui ?", "answerType": "short", "required": True},
    {"section": "Budget", "key": "budget", "label": "Budget prévu ?", "answerType": "number", "required": True},
    {"section": "Calendrier", "key": "debut", "label": "Date de début ?", "answerType": "date", "required": False},
    {"section": "Suivi", "key": "suivi", "label": "Comment suivre ?", "answerType": "long", "required": False},
]


@pytest.fixture
def sg(new_client):
    client = new_client()
    assert client.login("camille").status_code == 200
    return client


@pytest.fixture
def templates(sg):
    """Modèles actifs DPJ (questions ci-dessus), RMC et RPJ (questions par défaut)."""
    file_id = send_file(sg, "/api/templates/files", docx(), "modele.docx").json()["fileId"]
    for document_type in ("DPJ", "RMC", "RPJ"):
        body = {"documentType": document_type, "title": f"Modèle {document_type}", "fileId": file_id}
        if document_type == "DPJ":
            body["questions"] = QUESTIONS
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


def new_dpj(client, title="Jardins ouverts"):
    response = client.post("/api/documents", json={"type": "DPJ", "title": title, "plannedDate": "2027-03-01"})
    assert response.status_code == 201, response.text
    return response.json()


def commission_id(db, name):
    mandate = db.scalars(select(Mandate).where(Mandate.is_active)).one()
    return db.scalars(select(Commission).where(Commission.mandate_id == mandate.id, Commission.name == name)).one().id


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
    assert document["template"]["title"] == "Modèle DPJ"
    assert [q["key"] for q in document["questions"]] == ["idee", "public", "budget", "debut", "suivi"]
    assert all(q["value"] is None for q in document["questions"])
    assert document["sections"] == [] and document["canDelete"]
    assert document["mandate"]["name"] == "2026"
    assert lina.post("/api/documents", json={"type": "DPJ"}).status_code == 422
    other = lina.post("/api/documents", json={"type": "DPJ", "title": "x", "commissionId": 999999})
    assert messages(other) == {"commissionId": "Choisissez une commission du mandat actif."}
    assert len(db.scalars(select(AuditLog).where(AuditLog.action == "document.created")).all()) == 1


def test_template_is_frozen(lina, sg, templates):
    document = new_dpj(lina)
    # Le SG publie une version 2 du modèle : le document garde la version 1.
    sg.post("/api/templates", json={"documentType": "DPJ", "title": "Nouveau", "questions": QUESTIONS[:1]})
    again = lina.get(f"/api/documents/{document['id']}").json()
    assert again["template"]["version"] == 1 and len(again["questions"]) == 5
    assert new_dpj(lina, "Autre")["template"]["version"] == 2


def test_create_refused_without_template_or_onboarding(lina, db):
    missing = lina.post("/api/documents", json={"type": "DPJ", "title": "x"})
    assert (missing.status_code, missing.json()["code"]) == (409, "template_missing")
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
    assert [q["key"] for q in body["questions"]] == ["activites", "difficultes", "suites"]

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


def test_project_report(lina, yanis, templates, db):
    project = new_dpj(lina)
    report = lina.post("/api/documents", json={"type": "RPJ", "projectId": project["id"], "periodLabel": "Automne 2026"})
    assert report.status_code == 201
    assert report.json()["title"] == "Bilan · Jardins ouverts"
    assert report.json()["project"] == {"id": project["id"], "title": "Jardins ouverts"}
    assert lina.get("/api/documents/projects").json() == [{"id": project["id"], "title": "Jardins ouverts"}]
    refused = lina.post("/api/documents", json={"type": "RPJ", "projectId": report.json()["id"]})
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
    lina.put(f"/api/documents/{first['id']}/answers", json={"answers": [{"key": "idee", "value": "Un jardin"}]})
    assert lina.get("/api/documents").json()[0]["id"] == first["id"]  # modifié : remonte en tête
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
    assert [t["documentType"] for t in maya.get("/api/documents/templates").json()] == ["DPJ", "RMC", "RPJ"]


# ── Questionnaire ──


def test_answers(lina, templates):
    document = new_dpj(lina)
    url = f"/api/documents/{document['id']}/answers"
    saved = lina.put(url, json={"answers": [
        {"key": "idee", "value": "  Un jardin partagé.\nAvec des bacs.  "},
        {"key": "budget", "value": "150 000"},
        {"key": "debut", "value": "2027-03-01"},
    ]})
    assert saved.status_code == 200
    values = {q["key"]: q["value"] for q in saved.json()["questions"]}
    assert values == {"idee": "Un jardin partagé.\nAvec des bacs.", "public": None, "budget": "150 000", "debut": "2027-03-01", "suivi": None}
    # Les réponses non envoyées restent ; une réponse vide est effacée.
    cleared = lina.put(url, json={"answers": [{"key": "budget", "value": ""}]}).json()
    assert {q["key"]: q["value"] for q in cleared["questions"]}["idee"] == "Un jardin partagé.\nAvec des bacs."
    assert {q["key"]: q["value"] for q in cleared["questions"]}["budget"] is None

    refusals = [
        ({"key": "inconnue", "value": "x"}, "answers.0.key", "Cette question n'existe pas dans ce modèle."),
        ({"key": "budget", "value": "beaucoup"}, "answers.0.value", "Saisissez un nombre."),
        ({"key": "debut", "value": "31/02/2027"}, "answers.0.value", "Saisissez une date valide."),
        ({"key": "public", "value": "deux\nlignes"}, "answers.0.value", "Réponse sur une seule ligne."),
        ({"key": "public", "value": "x" * 501}, "answers.0.value", "500 caractères au plus."),
    ]
    for answer, field, message in refusals:
        response = lina.put(url, json={"answers": [answer]})
        assert response.status_code == 422
        assert {".".join(map(str, issue["loc"][1:])): issue["msg"] for issue in response.json()["detail"]} == {field: message}


# ── Brouillon ──


def test_compose():
    questions = [
        TemplateQuestion(id=index, position=index, section=q["section"], key=q["key"], label=q["label"],
                         answer_type=AnswerType(q["answerType"]), required=q["required"])
        for index, q in enumerate(QUESTIONS)
    ]
    sections = compose(questions, {0: "Un jardin.", 3: "2027-03-01"})
    assert sections == [
        ("I. Présentation", "Un jardin.\n[à compléter : Pour qui ?]"),
        ("II. Budget", "[à compléter : Budget prévu ?]"),
        ("III. Calendrier", "1 mars 2027"),
        # Rubrique dont toutes les questions sont facultatives et vides : elle reste vide.
        ("IV. Suivi", ""),
    ]
    assert [roman(n) for n in (1, 4, 9, 14, 40, 49)] == ["I", "IV", "IX", "XIV", "XL", "XLIX"]


def test_draft_keeps_author_corrections(lina, templates):
    document = new_dpj(lina)
    base = f"/api/documents/{document['id']}"
    lina.put(f"{base}/answers", json={"answers": [{"key": "idee", "value": "Un jardin."}, {"key": "public", "value": "Les voisins."}]})
    drafted = lina.post(f"{base}/draft").json()
    assert [s["title"] for s in drafted["sections"]] == ["I. Présentation", "II. Budget", "III. Calendrier", "IV. Suivi"]
    assert drafted["sections"][0]["body"] == "Un jardin.\nLes voisins."
    assert not any(s["edited"] for s in drafted["sections"])

    # L'auteur corrige la partie I ; un titre envoyé est ignoré (verrouillé).
    corrected = lina.put(f"{base}/sections", json={"sections": [{"position": 0, "body": "Un grand jardin partagé.\r\nOuvert à tous.", "title": "Autre"}]})
    assert corrected.status_code == 200
    assert corrected.json()["sections"][0] == {"position": 0, "title": "I. Présentation", "body": "Un grand jardin partagé.\nOuvert à tous.", "edited": True}

    # Nouvelles réponses puis nouvelle rédaction : la partie I corrigée ne bouge pas, la II se met à jour.
    lina.put(f"{base}/answers", json={"answers": [{"key": "idee", "value": "Autre idée."}, {"key": "budget", "value": "1200"}]})
    redrafted = lina.post(f"{base}/draft").json()
    assert redrafted["sections"][0]["body"] == "Un grand jardin partagé.\nOuvert à tous."
    assert redrafted["sections"][1]["body"] == "1200"
    assert len(redrafted["sections"]) == 4

    missing = lina.put(f"{base}/sections", json={"sections": [{"position": 9, "body": "x"}]})
    assert messages(missing) == {"position": "Cette partie n'existe pas."}


def test_sections_need_a_draft(lina, templates):
    document = new_dpj(lina)
    response = lina.put(f"/api/documents/{document['id']}/sections", json={"sections": [{"position": 0, "body": "x"}]})
    assert (response.status_code, response.json()["code"]) == (409, "draft_missing")
    early = lina.post(f"/api/documents/{document['id']}/validate")
    assert (early.status_code, early.json()["code"]) == (409, "draft_missing")


def test_dpj_from_draft_to_ready(lina, templates, db):
    """Critère de fin du lot : un DPJ passe de draft à ready."""
    document = new_dpj(lina)
    base = f"/api/documents/{document['id']}"
    lina.put(f"{base}/answers", json={"answers": [{"key": "idee", "value": "Un jardin."}]})
    lina.post(f"{base}/draft")

    ready = lina.post(f"{base}/validate")
    assert ready.status_code == 200
    assert ready.json()["status"] == "ready" and ready.json()["draftValidatedAt"] is not None
    assert lina.get("/api/documents").json()[0]["status"] == "ready"
    # Texte figé : ni réponses, ni texte, ni nouvelle rédaction.
    for method, url, body in [
        ("PUT", f"{base}/answers", {"answers": [{"key": "idee", "value": "x"}]}),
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
    lina.put(f"{base}/answers", json={"answers": [{"key": "idee", "value": "Un jardin."}]})
    lina.post(f"{base}/draft")
    assert lina.delete(base).status_code == 204
    assert db.get(Document, document["id"]) is None
    assert db.scalars(select(DocumentSection)).all() == []
    assert lina.get(base).status_code == 404


def test_signed_document_cannot_be_deleted(lina, templates, db):
    document = new_dpj(lina)
    version = db.scalars(select(DocumentVersion).where(DocumentVersion.document_id == document["id"])).one()
    stored = db.scalars(select(StoredFile)).first()  # le fichier du modèle suffit ici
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
