"""Lots 7 et 8 : procuration (selon le modèle général) et vérification publique."""

import hashlib
from datetime import date, timedelta

import pytest
from sqlalchemy import func, select, update

from app.models import AuditLog, Document, GeneralModel
from app.models.verification import normalise
from tests.test_auth import messages, user
from tests.test_configuration import docx, send_file
from tests.test_documents import lina, sg, templates  # noqa: F401
from tests.test_signature import maya, sign_body, signed_dpj, word_text  # noqa: F401

# Gabarit de procuration : quelques champs placés à leur balise, les autres non.
PRO_BODY = (
    "<w:p><w:r><w:t>Mandataire : {{beneficiaire_prenoms}} {{beneficiaire_nom}}</w:t></w:r></w:p>"
    "<w:p><w:r><w:t>Mandant : {{mandant_prenoms}} {{mandant_nom}}, {{fonction}}</w:t></w:r></w:p>"
    "<w:p><w:r><w:t>{{corps}}</w:t></w:r></w:p>"
    "<w:p><w:r><w:t>Fait à {{lieu_etablissement}}, le {{date}}.</w:t></w:r></w:p>"
)
TOMORROW = (date.today() + timedelta(days=1)).isoformat()
VALUES = {
    "beneficiaire_nom": "MOREAU",
    "beneficiaire_prenoms": "Lina",
    "beneficiaire_poste": "Membre",
    "evenement": "Assemblée Générale Ordinaire",
    "date_evenement": TOMORROW,
    "heure_evenement": "15:00",
    "lieu_etablissement": "Lille",
}


@pytest.fixture
def proxy_template(sg):
    file_id = send_file(sg, "/api/templates/files", docx(PRO_BODY), "procuration.docx").json()["fileId"]
    assert sg.post("/api/templates", json={"documentType": "PRO", "title": "Procuration", "fileId": file_id}).status_code == 201


# ── Procuration ──


def test_proxy_form(maya):
    form = maya.get("/api/proxies/model").json()
    assert form["version"] == 1
    assert [f["code"] for f in form["fields"]] == [
        "beneficiaire_nom", "beneficiaire_prenoms", "beneficiaire_poste", "evenement",
        "date_evenement", "heure_evenement", "lieu_evenement", "lieu_etablissement",
    ]
    assert [f["answerType"] for f in form["fields"]][4:6] == ["date", "time"]
    assert form["fields"][0]["text"] == "Nom de la personne qui vous représente"
    assert "{meta.organisation}" in form["fixedText"]


def test_proxy(maya, proxy_template, db):
    response = maya.post("/api/proxies", json={"values": VALUES})
    assert response.status_code == 200, response.text
    assert response.headers["content-disposition"] == f'attachment; filename="procuration-{date.today().isoformat()}.docx"'
    text = word_text(response.content)
    assert "Mandataire : Lina MOREAU" in text and "Mandant : Maya Faure, Membre" in text
    assert "Fait à Lille, le " in text
    # Texte fixe, avec le nom de l'organisation.
    assert "Dans le respect des statuts et règlement de la JCI Cotonou Etoile, la présente procuration" in text
    # Champs sans balise dans ce gabarit : ajoutés dans {{corps}}, en toutes lettres.
    assert "Pour quel événement ? Assemblée Générale Ordinaire" in text and "Heure (facultatif) 15 h" in text
    assert "Lieu (facultatif)" not in text  # vide : rien n'est écrit
    assert "Signé par" not in text  # signée à la main, pas dans NEXUS
    # Rien n'est enregistré, sauf le journal (sans les valeurs saisies).
    assert db.scalar(select(func.count()).select_from(Document)) == 0
    log = db.scalars(select(AuditLog).where(AuditLog.action == "proxy.generated")).one()
    assert log.actor_id == user(db, "maya").id and "MOREAU" not in str(log.data)


def test_proxy_refusals(maya, new_client, proxy_template, db):
    missing = maya.post("/api/proxies", json={"values": {}})
    assert set(messages(missing)) == {
        "beneficiaire_nom", "beneficiaire_prenoms", "beneficiaire_poste", "evenement", "date_evenement", "lieu_etablissement",
    }
    assert messages(maya.post("/api/proxies", json={"values": VALUES | {"beneficiaire_nom": "X"}})) == {
        "beneficiaire_nom": "2 caractères au minimum."
    }
    assert messages(maya.post("/api/proxies", json={"values": VALUES | {"heure_evenement": "midi"}})) == {
        "heure_evenement": "Saisissez une heure (ex. 15:30)."
    }
    assert messages(maya.post("/api/proxies", json={"values": VALUES | {"autre": "x"}})) == {
        "autre": "Ce champ n'existe pas dans le modèle."
    }
    assert new_client().post("/api/proxies", json={"values": VALUES}).status_code == 401
    admin = new_client()
    admin.post("/api/auth/login", json={"email": "nora@nexus.test", "password": "Nexus2026!"})
    assert admin.post("/api/proxies", json={"values": VALUES}).status_code == 403


def test_proxy_needs_a_template_and_a_model(maya, db):
    missing = maya.post("/api/proxies", json={"values": VALUES})
    assert (missing.status_code, missing.json()["code"]) == (409, "template_missing")
    db.execute(update(GeneralModel).where(GeneralModel.document_type == "PRO").values(is_active=False))
    db.commit()
    no_model = maya.post("/api/proxies", json={"values": VALUES})
    assert (no_model.status_code, no_model.json()["code"]) == (409, "model_missing")
    assert maya.get("/api/proxies/model").json()["code"] == "model_missing"


# ── Vérification publique ──


def test_normalise():
    assert normalise("abcd efgh") == "ABCD-EFGH" == normalise(" ABCD-EFGH ")
    assert normalise("ABCD-EFG") is None and normalise("ABCD-EFG!") is None


def test_verify_code(lina, templates, new_client, db):
    signed = signed_dpj(lina)
    code = signed["signature"]["verificationCode"]
    visitor = new_client("203.0.113.7")  # sans connexion
    response = visitor.get(f"/api/verification/{code.lower().replace('-', '')}")
    assert response.status_code == 200, response.text
    result = response.json()
    assert result == {
        "code": code,
        "organisation": "JCI Cotonou Etoile",
        "documentType": "DPJ",
        "reference": "JCICE-DPJ-2026-2026-001",
        "signerName": "Lina Moreau",
        "signerRole": "Directeur de projet",
        "signedAt": result["signedAt"],
        "version": 1,
        "sha256": signed["signature"]["sha256"],
        "replaced": False,
        "latestVersion": 1,
    }
    # Jamais le contenu : ni titre, ni texte.
    assert "Jardins" not in response.text and "jardin" not in response.text
    # L'empreinte est celle du Word signé : un fichier modifié ne correspond plus.
    word = lina.get(f"/api/documents/{signed['id']}/versions/1/file").content
    assert hashlib.sha256(word).hexdigest() == result["sha256"]
    assert hashlib.sha256(word + b" ").hexdigest() != result["sha256"]

    for unknown in ("ZZZZ-ZZZZ", "pas-un-code"):
        missing = visitor.get(f"/api/verification/{unknown}")
        assert (missing.status_code, missing.json()["code"]) == (404, "code_not_found")
    logs = db.scalars(select(AuditLog).where(AuditLog.action == "verification.checked").order_by(AuditLog.id)).all()
    assert [log.data["found"] for log in logs] == [True, False, False]
    assert logs[0].target_id == signed["id"] and str(logs[0].ip_address) == "203.0.113.7"


def test_replaced_version(lina, sg, templates, new_client):
    signed = signed_dpj(lina)
    base = f"/api/documents/{signed['id']}"
    sg.post(f"/api/submissions/{signed['id']}/correction", json={"reason": "Budget."})
    lina.post(f"{base}/versions")
    visitor = new_client()
    v1 = signed["signature"]["verificationCode"]
    # Une v2 en brouillon ne remplace pas encore la v1 : seule une signature plus récente compte.
    assert visitor.get(f"/api/verification/{v1}").json()["replaced"] is False
    lina.post(f"{base}/validate")
    v2 = lina.post(f"{base}/sign", json=sign_body()).json()["signature"]["verificationCode"]
    old = visitor.get(f"/api/verification/{v1}").json()
    assert (old["replaced"], old["version"], old["latestVersion"]) == (True, 1, 2)
    new = visitor.get(f"/api/verification/{v2}").json()
    assert (new["replaced"], new["version"]) == (False, 2)


def test_verification_is_rate_limited(new_client):
    visitor = new_client("198.51.100.4")
    for _ in range(30):
        assert visitor.get("/api/verification/ABCD-EFGH").status_code == 404
    blocked = visitor.get("/api/verification/ABCD-EFGH")
    assert (blocked.status_code, blocked.json()["code"]) == (429, "too_many_attempts")
    assert blocked.headers["retry-after"] == "900"
    assert new_client("198.51.100.5").get("/api/verification/ABCD-EFGH").status_code == 404
