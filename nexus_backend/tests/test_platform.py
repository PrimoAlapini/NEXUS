"""Espace du Super Admin : organisations."""

import pytest
from sqlalchemy import select

from app.controllers import platform_controller
from app.models import AuditLog, Document, Mandate, Organisation, User, UserSession
from app.models.enums import DocumentType
from tests.conftest import DOMAIN
from tests.test_auth import activation, link_token, messages, user

URL = "/api/admin/organisations"
SG = "secretariat@mda.test"
NEW = {"name": " Maison des Associations ", "code": "mda", "sgEmail": "Secretariat@MDA.test"}


@pytest.fixture
def admin(new_client):
    client = new_client()
    assert client.login("nora@nexus.test").status_code == 200
    return client


@pytest.fixture
def jci(db):
    return db.scalars(select(Organisation.id)).one()


def test_reserved_to_super_admin(client, jci):
    calls = [
        ("GET", URL),
        ("POST", URL),
        ("GET", f"{URL}/{jci}"),
        ("GET", f"{URL}/999999"),
        ("POST", f"{URL}/{jci}/invitation"),
        ("POST", f"{URL}/{jci}/disable"),
        ("POST", f"{URL}/{jci}/enable"),
        ("DELETE", f"{URL}/{jci}"),
    ]
    assert {client.request(*call).status_code for call in calls} == {401}
    client.login("camille")  # même une SG, et même pour sa propre organisation
    assert {client.request(*call).status_code for call in calls} == {403}


def test_list(admin, db, jci):
    mandate = db.scalars(select(Mandate).where(Mandate.is_active)).one()
    for number, reference in enumerate(["REF-1", "REF-2", None]):
        db.add(
            Document(
                organisation_id=jci,
                mandate_id=mandate.id,
                author_id=user(db, "lina").id,
                document_type=DocumentType.DPJ,
                title=f"Projet {number}",
                reference=reference,
            )
        )
    db.commit()
    [organisation] = admin.get(URL).json()
    assert organisation["name"] == "JCI Cotonou Etoile" and organisation["code"] == "JCICE"
    assert organisation["status"] == "active" and organisation["onboardingCompleted"] is True
    assert organisation["sg"]["email"] == f"camille@{DOMAIN}"
    assert organisation["sg"]["name"].startswith("Camille")
    assert organisation["members"] == 4  # ni l'invitée, ni le compte désactivé
    assert organisation["signedDocuments"] == 2
    assert admin.get(f"{URL}/{jci}").json() == organisation


def test_create_then_sg_activates(admin, new_client, mails):
    """Critère de fin du lot : une organisation créée a un SG qui active son compte."""
    response = admin.post(URL, json=NEW)
    created = response.json()
    assert response.status_code == 201
    assert created["name"] == "Maison des Associations" and created["code"] == "MDA"
    assert created["status"] == "pending" and created["members"] == 0
    assert created["onboardingCompleted"] is False
    assert created["sg"]["email"] == SG and created["sg"]["name"] is None
    assert created["sg"]["status"] == "invited" and created["sg"]["invitedAt"]

    [(to, _, body)] = mails
    assert to == SG and "Maison des Associations" in body

    browser = new_client()
    account = browser.post("/api/auth/activation", json=activation(link_token(body))).json()
    assert account["roles"] == ["member", "org_admin"]
    assert account["organisation"]["code"] == "MDA" and account["mandate"] is None

    after = admin.get(f"{URL}/{created['id']}").json()
    assert after["status"] == "active" and after["members"] == 1
    assert after["sg"]["name"] == "Louise Petit"
    assert len(admin.get(URL).json()) == 2


def test_create_refuses_what_is_taken(admin, mails, db):
    taken = admin.post(URL, json=NEW | {"code": "jcice", "sgEmail": f"MAYA@{DOMAIN}"})
    assert taken.status_code == 422
    assert messages(taken) == {
        "code": "Ce code est déjà utilisé par une autre organisation.",
        "sgEmail": "Un compte NEXUS existe déjà avec cette adresse.",
    }
    assert mails == [] and len(db.scalars(select(Organisation)).all()) == 1


def test_simultaneous_creation(admin, mails, monkeypatch):
    """Le code est pris entre la vérification et l'enregistrement : la base tranche."""
    check, calls = platform_controller.creation_conflicts, []

    def late_check(*args):
        calls.append(args)
        return {} if len(calls) == 1 else check(*args)

    monkeypatch.setattr(platform_controller, "creation_conflicts", late_check)
    response = admin.post(URL, json=NEW | {"code": "JCICE"})
    assert response.status_code == 422 and list(messages(response)) == ["code"]
    assert mails == []


@pytest.mark.parametrize("code", ["AB", "A" * 13, "M D A", "ÉTOILE", "MDA-1", "MDA\x00", " "])
def test_invalid_code(admin, code):
    response = admin.post(URL, json=NEW | {"code": code})
    assert response.status_code == 422 and list(messages(response)) == ["code"]


def test_missing_fields(admin):
    assert set(messages(admin.post(URL, json={"name": " "}))) == {"name", "code", "sgEmail"}


def test_unknown_organisation(admin):
    response = admin.get(f"{URL}/999999")
    assert response.status_code == 404 and response.json()["code"] == "organisation_not_found"
    for odd in ("abc", "0", str(2**70)):
        assert admin.get(f"{URL}/{odd}").status_code == 422


def test_resend_invitation(admin, client, mails):
    created = admin.post(URL, json=NEW).json()
    url = f"{URL}/{created['id']}/invitation"
    assert admin.post(url).status_code == 200
    old, new = (link_token(body) for _, _, body in mails)
    assert client.post("/api/auth/invitation", json={"token": old}).status_code == 410
    assert client.post("/api/auth/activation", json=activation(new)).status_code == 200

    response = admin.post(url)
    assert response.status_code == 409 and response.json()["code"] == "already_activated"
    assert len(mails) == 2


def test_disabled_before_activation(admin, client, mails):
    created = admin.post(URL, json=NEW).json()
    link = {"token": link_token(mails[0][2])}
    assert admin.post(f"{URL}/{created['id']}/disable").json()["status"] == "disabled"
    assert client.post("/api/auth/invitation", json=link).status_code == 410
    response = admin.post(f"{URL}/{created['id']}/invitation")
    assert response.status_code == 409 and response.json()["code"] == "organisation_disabled"
    assert admin.post(f"{URL}/{created['id']}/enable").json()["status"] == "pending"
    assert client.post("/api/auth/invitation", json=link).status_code == 200


def test_disable_and_enable(admin, client, db, jci):
    client.login("maya")
    for _ in range(2):  # répétable
        assert admin.post(f"{URL}/{jci}/disable").json()["status"] == "disabled"
    assert client.get("/api/auth/me").status_code == 401
    assert len(db.scalars(select(UserSession)).all()) == 1  # reste celle du Super Admin
    assert client.get("/api/auth/csrf").status_code == 204
    assert client.login("maya").json()["code"] == "organisation_disabled"

    assert admin.post(f"{URL}/{jci}/enable").json()["status"] == "active"
    assert client.login("maya").status_code == 200
    actions = db.scalars(select(AuditLog.action).where(AuditLog.target_type == "organisations"))
    assert sorted(actions) == ["organisation.disabled", "organisation.enabled"]


def test_delete(admin, client, db, jci, mails):
    client.login("maya")
    assert admin.delete(f"{URL}/{jci}").status_code == 204
    assert client.get("/api/auth/me").status_code == 401
    assert client.get("/api/auth/csrf").status_code == 204
    assert client.login("maya").json()["code"] == "invalid_credentials"
    assert admin.get(URL).json() == []
    assert admin.get(f"{URL}/{jci}").status_code == 404
    assert admin.delete(f"{URL}/{jci}").status_code == 404

    # Les données restent en base ; le code et les adresses sont de nouveau libres.
    assert db.get(Organisation, jci) is not None
    again = admin.post(URL, json=NEW | {"code": "JCICE", "sgEmail": f"camille@{DOMAIN}"})
    assert again.status_code == 201
    log = db.scalars(select(AuditLog).where(AuditLog.action == "organisation.deleted")).one()
    assert (log.organisation_id, log.target_id, log.data["code"]) == (jci, jci, "JCICE")


def test_super_admin_survives_deletion(admin, db, jci):
    admin.delete(f"{URL}/{jci}")
    assert db.scalars(select(User.email).where(User.deleted_at.is_(None))).all() == ["nora@nexus.test"]
    assert admin.get("/api/auth/me").status_code == 200


def test_csrf_is_required(admin, jci):
    response = admin.post(f"{URL}/{jci}/disable", headers={"X-CSRF-Token": ""})
    assert response.status_code == 403 and response.json()["code"] == "csrf_invalid"
