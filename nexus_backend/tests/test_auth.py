import re
from datetime import UTC, datetime, timedelta
from typing import Annotated

import pytest
from fastapi import Depends, FastAPI
from sqlalchemy import func, select

from app.core.auth import CurrentAccount, require_roles
from app.core.database import get_db
from app.core.errors import register_error_handlers
from app.main import app
from app.models import AuditLog, Mandate, Organisation, User, UserSession, UserToken
from app.models.access import Role
from app.models.credentials import issue_token, password_problem
from app.models.enums import AccountStatus, OrganisationStatus, TokenPurpose
from tests.conftest import DOMAIN, PASSWORD

NEW_PASSWORD = "Harmattan2027"


def user(db, name):
    return db.scalars(select(User).where(User.email == f"{name}@{DOMAIN}")).one()


def messages(response):
    """Erreurs d'une 422, par champ."""
    return {issue["loc"][-1]: issue["msg"] for issue in response.json()["detail"]}


def link_token(body):
    return re.search(r"\?jeton=(\S+)", body).group(1)


# ── Connexion et session ──


@pytest.mark.parametrize(
    ("email", "roles"),
    [
        ("nora@nexus.test", ["super_admin"]),
        (f"camille@{DOMAIN}", ["member", "org_admin", "project_lead"]),
        (f"yanis@{DOMAIN}", ["member", "unit_head"]),
        (f"lina@{DOMAIN}", ["member", "project_lead"]),
        (f"maya@{DOMAIN}", ["member"]),
    ],
)
def test_each_profile_signs_in_with_its_roles(client, email, roles):
    response = client.login(email)
    assert response.status_code == 200
    assert response.json()["roles"] == roles
    assert client.get("/api/auth/me").json() == response.json()


def test_account_view_matches_the_frontend_type(client):
    body = client.login("yanis").json()
    assert (body["firstName"], body["lastName"], body["status"]) == ("Yanis", "Martin", "active")
    assert body["organisation"]["code"] == "JCICE"
    assert body["organisation"]["onboardingCompleted"] is True
    assert body["mandate"]["name"] == "2026"
    assert [c["name"] for c in body["commissions"]] == [
        "Communication et Marketing",
        "Relations Extérieures",
    ]


def test_super_admin_has_no_organisation(client):
    body = client.login("nora@nexus.test").json()
    assert body["organisation"] is None and body["mandate"] is None and body["commissions"] == []


def test_roles_follow_the_active_mandate(client, db):
    client.login("yanis")
    db.scalars(select(Mandate).where(Mandate.is_active)).one().is_active = False
    db.commit()
    body = client.get("/api/auth/me").json()
    assert body["roles"] == ["member"] and body["mandate"] is None


def test_email_is_not_case_sensitive(client):
    assert client.login(f"  MAYA@{DOMAIN.upper()} ").status_code == 200


def test_session_cookie_is_protected_and_not_stored(client, db):
    response = client.login("maya")
    cookies = {c.split("=")[0]: c for c in response.headers.get_list("set-cookie")}
    assert "HttpOnly" in cookies["nexus_session"] and "SameSite=lax" in cookies["nexus_session"]
    assert "HttpOnly" not in cookies["nexus_csrf"]
    assert client.cookies["nexus_session"] not in db.scalars(select(UserSession.id)).all()


@pytest.mark.parametrize("name", ["maya", "louise", "inconnu"])
def test_wrong_credentials_give_the_same_answer(client, name):
    response = client.login(name, "Mauvais12345")
    assert response.status_code == 401
    assert response.json() == {
        "detail": "Adresse e-mail ou mot de passe incorrect.",
        "code": "invalid_credentials",
    }


def test_disabled_account(client):
    assert client.login("hugo").json()["code"] == "account_disabled"
    # Sans le bon mot de passe, on n'apprend pas que le compte est désactivé.
    assert client.login("hugo", "Mauvais12345").json()["code"] == "invalid_credentials"


def test_disabled_organisation_closes_the_space(client, new_client, db):
    client.login("maya")
    db.scalars(select(Organisation)).one().status = OrganisationStatus.DISABLED
    db.commit()
    assert client.get("/api/auth/me").status_code == 401
    assert new_client().login("maya").json()["code"] == "organisation_disabled"


def test_deleted_account_cannot_sign_in(client, db):
    user(db, "maya").deleted_at = datetime.now(UTC)
    db.commit()
    assert client.login("maya").json()["code"] == "invalid_credentials"


def test_disabling_an_account_ends_its_session(client, db):
    client.login("maya")
    user(db, "maya").status = AccountStatus.DISABLED
    db.commit()
    assert client.get("/api/auth/me").status_code == 401
    assert db.scalar(select(func.count()).select_from(UserSession)) == 0


def test_me_without_session(client):
    response = client.get("/api/auth/me")
    assert response.status_code == 401 and response.json()["code"] == "unauthenticated"


def test_expired_session(client, db):
    client.login("maya")
    db.scalars(select(UserSession)).one().expires_at = datetime.now(UTC) - timedelta(seconds=1)
    db.commit()
    assert client.get("/api/auth/me").status_code == 401


def test_session_is_extended_when_used(client, db):
    client.login("maya")
    session = db.scalars(select(UserSession)).one()
    session.expires_at = datetime.now(UTC) + timedelta(days=1)
    db.commit()
    response = client.get("/api/auth/me")
    assert "nexus_session" in response.headers["set-cookie"]
    db.refresh(session)
    assert session.expires_at > datetime.now(UTC) + timedelta(days=6)
    # Juste après, rien n'est réécrit.
    assert "set-cookie" not in client.get("/api/auth/me").headers


def test_signing_in_again_replaces_the_session(client, db):
    client.login("maya")
    client.login("lina")
    assert db.scalars(select(UserSession.user_id)).all() == [user(db, "lina").id]


def test_logout(client):
    client.login("maya")
    stolen = client.cookies["nexus_session"]
    assert client.post("/api/auth/logout").status_code == 204
    assert "nexus_session" not in client.cookies
    client.cookies.set("nexus_session", stolen)
    assert client.get("/api/auth/me").status_code == 401


def test_logout_without_session(client):
    assert client.post("/api/auth/logout").status_code == 204


# ── Tentatives répétées ──


def test_login_attempts_are_limited_per_account(client, new_client):
    for _ in range(5):
        assert client.login("maya", "Mauvais12345").status_code == 401
    blocked = client.login("maya")
    assert blocked.status_code == 429 and blocked.json()["code"] == "too_many_attempts"
    assert blocked.headers["retry-after"] == "900"
    # Ni les autres comptes, ni la même personne ailleurs ne sont bloqués.
    assert client.login("lina").status_code == 200
    assert new_client("10.0.0.2").login("maya").status_code == 200


def test_login_attempts_are_limited_per_address(client):
    for index in range(30):
        assert client.login(f"personne{index}", "Mauvais12345").status_code == 401
    assert client.login("maya").status_code == 429


# ── CSRF ──


def test_csrf_token_is_required(client):
    body = {"email": f"maya@{DOMAIN}", "password": PASSWORD}
    for token in ("", "faux", "é"):
        response = client.post(
            "/api/auth/login", json=body, headers={"X-CSRF-Token": token.encode("utf-8")}
        )
        assert response.status_code == 403 and response.json()["code"] == "csrf_invalid"


def test_csrf_token_belongs_to_the_session(client):
    client.login("maya")
    own = client.cookies["nexus_csrf"]
    client.cookies.delete("nexus_csrf")
    client.cookies.set("nexus_csrf", "jeton-pose-par-un-autre-site")
    body = {"currentPassword": PASSWORD, "newPassword": NEW_PASSWORD}
    assert client.put("/api/auth/password", json=body).json()["code"] == "csrf_invalid"
    # Le frontend redemande le jeton : il retrouve celui de sa session.
    client.cookies.delete("nexus_csrf")
    client.get("/api/auth/csrf")
    assert client.cookies["nexus_csrf"] == own


def test_refusals_are_readable_from_the_frontend_origin(client):
    origin = "http://localhost:5173"
    response = client.post("/api/auth/logout", headers={"Origin": origin, "X-CSRF-Token": "faux"})
    assert response.status_code == 403
    assert response.headers["access-control-allow-origin"] == origin


# ── Erreurs de validation ──


def test_validation_errors_are_french_and_never_echo_the_password(client):
    response = client.post("/api/auth/login", json={"email": "pas-une-adresse", "password": ""})
    assert response.status_code == 422
    assert messages(response) == {
        "email": "Adresse e-mail invalide.",
        "password": "Ce champ est obligatoire.",
    }
    response = client.post("/api/auth/login", json={"password": "TresSecret2026"})
    assert messages(response) == {"email": "Ce champ est obligatoire."}
    assert "TresSecret2026" not in response.text


@pytest.mark.parametrize("email", ["a\x00@b.fr", "é" * 300 + "@b.fr"])
def test_odd_input_is_refused_cleanly(client, email):
    response = client.post("/api/auth/login", json={"email": email, "password": "x"})
    assert response.status_code == 422


def test_odd_passwords_do_not_crash(client):
    assert client.login("maya", "a\x00b").status_code == 401


# ── Activation ──


def activation(token, **changes):
    body = {"token": token, "firstName": " Louise ", "lastName": "Petit", "password": NEW_PASSWORD}
    return body | changes


def test_activation(client, new_client, db):
    token = issue_token(db, user(db, "louise"), TokenPurpose.ACTIVATION)
    db.commit()

    invitation = client.post("/api/auth/invitation", json={"token": token})
    assert invitation.json() == {
        "email": f"louise@{DOMAIN}",
        "organisation": "JCI Cotonou Etoile",
    }

    response = client.post("/api/auth/activation", json=activation(token))
    assert response.status_code == 200
    assert response.json()["firstName"] == "Louise" and response.json()["status"] == "active"
    assert client.get("/api/auth/me").status_code == 200
    assert user(db, "louise").activated_at is not None

    # Le lien ne sert qu'une fois, et le mot de passe choisi fonctionne.
    other = new_client()
    assert other.post("/api/auth/activation", json=activation(token)).status_code == 410
    assert other.login("louise", NEW_PASSWORD).status_code == 200


def test_activation_errors_keep_the_link_usable(client, db):
    token = issue_token(db, user(db, "louise"), TokenPurpose.ACTIVATION)
    db.commit()
    response = client.post("/api/auth/activation", json=activation(token, password="court1"))
    assert "10 caractères" in messages(response)["password"]
    response = client.post("/api/auth/activation", json=activation(token, firstName="  "))
    assert messages(response) == {"firstName": "Ce champ est obligatoire."}
    assert client.post("/api/auth/invitation", json={"token": token}).status_code == 200


def test_expired_unknown_or_replaced_invitation(client, db):
    louise = user(db, "louise")
    first = issue_token(db, louise, TokenPurpose.ACTIVATION)
    second = issue_token(db, louise, TokenPurpose.ACTIVATION)
    db.commit()
    check = lambda token: client.post("/api/auth/invitation", json={"token": token})  # noqa: E731
    assert check(first).status_code == 410  # remplacé par le second
    assert check("inconnu").json()["code"] == "link_expired"
    assert check(second).status_code == 200
    db.scalars(select(UserToken)).one().expires_at = datetime.now(UTC) - timedelta(seconds=1)
    db.commit()
    assert check(second).status_code == 410


# ── Mot de passe oublié ──


def test_forgot_and_reset(client, new_client, db, mails):
    other_device = new_client()
    other_device.login("maya")

    response = client.post("/api/auth/password/forgot", json={"email": f"maya@{DOMAIN}"})
    assert response.status_code == 204
    [(to, _, body)] = mails
    assert to == f"maya@{DOMAIN}"
    token = link_token(body)

    assert client.post("/api/auth/password/check", json={"token": token}).status_code == 204
    reset = {"token": token, "password": NEW_PASSWORD}
    assert client.post("/api/auth/password/reset", json=reset).status_code == 204
    assert client.post("/api/auth/password/reset", json=reset).status_code == 410
    assert "modifié" in mails[-1][1]

    assert other_device.get("/api/auth/me").status_code == 401
    assert client.login("maya").status_code == 401
    assert client.login("maya", NEW_PASSWORD).status_code == 200


@pytest.mark.parametrize("name", ["inconnu", "louise", "hugo"])
def test_forgot_says_nothing_about_the_account(client, mails, name):
    response = client.post("/api/auth/password/forgot", json={"email": f"{name}@{DOMAIN}"})
    assert response.status_code == 204 and mails == []


def test_forgot_does_not_flood_a_mailbox(client, mails):
    for _ in range(5):
        response = client.post("/api/auth/password/forgot", json={"email": f"maya@{DOMAIN}"})
        assert response.status_code == 204
    assert len(mails) == 3


def test_links_are_not_interchangeable(client, db):
    token = issue_token(db, user(db, "louise"), TokenPurpose.ACTIVATION)
    db.commit()
    assert client.post("/api/auth/password/check", json={"token": token}).status_code == 410


# ── Changement depuis le profil ──


def test_change_password(client, new_client, mails):
    other_device = new_client()
    other_device.login("maya")
    client.login("maya")

    body = {"currentPassword": "Mauvais12345", "newPassword": NEW_PASSWORD}
    response = client.put("/api/auth/password", json=body)
    assert messages(response) == {"currentPassword": "Le mot de passe actuel est incorrect."}

    body = {"currentPassword": PASSWORD, "newPassword": "maya-123456"}
    response = client.put("/api/auth/password", json=body)
    assert "adresse e-mail" in messages(response)["newPassword"]

    body = {"currentPassword": PASSWORD, "newPassword": NEW_PASSWORD}
    assert client.put("/api/auth/password", json=body).status_code == 204
    assert client.get("/api/auth/me").status_code == 200
    assert other_device.get("/api/auth/me").status_code == 401
    assert len(mails) == 1


def test_change_password_requires_a_session(client):
    body = {"currentPassword": PASSWORD, "newPassword": NEW_PASSWORD}
    assert client.put("/api/auth/password", json=body).status_code == 401


@pytest.mark.parametrize(
    ("password", "accepted"),
    [
        ("Harmattan2027", True),
        ("court1", False),
        ("sanschiffreici", False),
        ("12345678901", False),
        ("xxMAYAxx12345", False),
    ],
)
def test_password_rules(password, accepted):
    assert (password_problem(password, "maya@exemple.fr") is None) is accepted


# ── Droits et journal ──


def test_require_roles(new_client):
    """Contrôle par rôle, sur une route de test (les vraies arrivent avec les lots suivants)."""
    probe = FastAPI()
    register_error_handlers(probe)

    @probe.get("/sg")
    def only_sg(current: Annotated[CurrentAccount, Depends(require_roles(Role.ORG_ADMIN))]):
        return current.organisation_id

    browser = new_client()
    probe.dependency_overrides[get_db] = app.dependency_overrides[get_db]
    app.mount("/probe", probe)
    try:
        assert browser.get("/probe/sg").status_code == 401
        browser.login("maya")
        assert browser.get("/probe/sg").json()["code"] == "forbidden"
        browser.login("camille")
        assert browser.get("/probe/sg").status_code == 200
    finally:
        app.router.routes.pop()


def test_journal_keeps_no_secret(client, db):
    client.login("maya", "Mauvais12345")
    client.login("maya")
    client.post("/api/auth/logout")
    logs = db.scalars(select(AuditLog).order_by(AuditLog.id)).all()
    assert [log.action for log in logs] == ["auth.login_failed", "auth.login", "auth.logout"]
    assert logs[0].data == {"email": f"maya@{DOMAIN}"}
    assert str(logs[0].ip_address) == "127.0.0.1"


def test_health(client):
    assert client.get("/api/health").json()["database"] == "ok"
