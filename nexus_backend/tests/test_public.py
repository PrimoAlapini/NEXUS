"""Lot 7 : procuration et vérification publique."""

import hashlib
from datetime import date, timedelta

import pytest
from sqlalchemy import func, select

from app.models import AuditLog, Document
from app.models.verification import normalise
from tests.test_auth import messages, user
from tests.test_configuration import docx, send_file
from tests.test_documents import lina, sg, templates  # noqa: F401
from tests.test_signature import maya, sign_body, signed_dpj, word_text  # noqa: F401

PRO_BODY = "<w:p><w:r><w:t>Mandataire : {{mandataire}}</w:t></w:r></w:p><w:p><w:r><w:t>{{corps}}</w:t></w:r></w:p>"
TOMORROW = (date.today() + timedelta(days=1)).isoformat()


@pytest.fixture
def proxy_template(sg):
    file_id = send_file(sg, "/api/templates/files", docx(PRO_BODY), "procuration.docx").json()["fileId"]
    assert sg.post("/api/templates", json={"documentType": "PRO", "title": "Procuration", "fileId": file_id}).status_code == 201


def proxy_body(db, **changes):
    return {"beneficiaryId": user(db, "lina").id, "meeting": "Assemblée des membres", "meetingDate": TOMORROW} | changes


# ── Procuration ──


def test_proxy(maya, proxy_template, db):
    response = maya.post("/api/proxies", json=proxy_body(db, place="Maison des jeunes", scope="Voter le budget."))
    assert response.status_code == 200, response.text
    assert response.headers["content-disposition"] == f'attachment; filename="procuration-{TOMORROW}.docx"'
    text = word_text(response.content)
    assert "Mandataire : Lina Moreau" in text
    assert "Je soussigné(e) Maya Faure, membre de JCI Cotonou Etoile, donne pouvoir à Lina Moreau" in text
    assert "« Assemblée des membres »" in text and "qui se tiendra à Maison des jeunes" in text
    assert "Étendue du pouvoirVoter le budget." in text and "Bon pour pouvoir" in text
    assert "Signé par" not in text  # signée à la main, pas dans NEXUS
    # Rien n'est enregistré, sauf le journal.
    assert db.scalar(select(func.count()).select_from(Document)) == 0
    log = db.scalars(select(AuditLog).where(AuditLog.action == "proxy.generated")).one()
    assert log.actor_id == user(db, "maya").id and log.data["meeting_date"] == TOMORROW


def test_proxy_refusals(maya, new_client, proxy_template, db):
    assert messages(maya.post("/api/proxies", json=proxy_body(db, beneficiaryId=user(db, "maya").id))) == {
        "beneficiaryId": "Choisissez un autre membre que vous-même."
    }
    for name in ("louise", "hugo"):  # invitée, désactivé
        refused = maya.post("/api/proxies", json=proxy_body(db, beneficiaryId=user(db, name).id))
        assert messages(refused) == {"beneficiaryId": "Choisissez un membre actif de votre organisation."}
    assert messages(maya.post("/api/proxies", json=proxy_body(db, meeting="Pique-nique"))) == {
        "meeting": "Choisissez un des types de réunion de votre organisation."
    }
    yesterday = (date.today() - timedelta(days=1)).isoformat()
    assert messages(maya.post("/api/proxies", json=proxy_body(db, meetingDate=yesterday))) == {
        "meetingDate": "Cette réunion a déjà eu lieu."
    }
    assert new_client().post("/api/proxies", json=proxy_body(db)).status_code == 401
    admin = new_client()
    admin.post("/api/auth/login", json={"email": "nora@nexus.test", "password": "Nexus2026!"})
    assert admin.post("/api/proxies", json=proxy_body(db)).status_code == 403


def test_proxy_needs_a_template(maya, db):
    missing = maya.post("/api/proxies", json=proxy_body(db))
    assert (missing.status_code, missing.json()["code"]) == (409, "template_missing")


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
