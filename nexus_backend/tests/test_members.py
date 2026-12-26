"""Lot 4 : membres de l'organisation et affectations du mandat."""

import pytest
from sqlalchemy import select

from app.models import AuditLog, Commission, Mandate, User
from app.models.enums import AccountStatus
from app.models.mandate import ProjectLeadAssignment
from app.models.user import UserSession, UserToken
from tests.conftest import DOMAIN
from tests.test_auth import activation, link_token, messages, user


@pytest.fixture
def sg(new_client):
    client = new_client()
    assert client.login("camille").status_code == 200
    return client


@pytest.fixture
def mandate(db):
    return db.scalars(select(Mandate).where(Mandate.is_active)).one()


def commission(db, mandate, name):
    return db.scalars(
        select(Commission).where(Commission.mandate_id == mandate.id, Commission.name == name)
    ).one()


def actions(db, action):
    return db.scalars(select(AuditLog).where(AuditLog.action == action)).all()


def other_organisation(new_client):
    """Une deuxième organisation, créée par le Super Admin ; renvoie l'id de son SG invité."""
    admin = new_client()
    assert admin.post("/api/auth/login", json={"email": "nora@nexus.test", "password": "Nexus2026!"}).status_code == 200
    created = admin.post(
        "/api/admin/organisations",
        json={"name": "Maison des Associations", "code": "MDA", "sgEmail": "sg@mda.test"},
    )
    assert created.status_code == 201
    return created


# ── Droits ──


def test_rights(new_client, sg, db, mandate):
    yanis = user(db, "yanis")
    writes = [
        ("POST", "/api/members/invitations"),
        ("POST", f"/api/members/{yanis.id}/invitation"),
        ("POST", f"/api/members/{yanis.id}/disable"),
        ("POST", f"/api/members/{yanis.id}/enable"),
        ("DELETE", f"/api/members/{yanis.id}"),
        ("PUT", f"/api/members/{yanis.id}/org-admin"),
        ("GET", f"/api/mandates/{mandate.id}/assignments"),
        ("PUT", f"/api/commissions/{mandate.commissions[0].id}/officer"),
        ("POST", f"/api/mandates/{mandate.id}/project-leads"),
        ("DELETE", f"/api/mandates/{mandate.id}/project-leads/{yanis.id}"),
    ]
    anonymous = new_client()
    assert {anonymous.request(*call).status_code for call in writes + [("GET", "/api/members")]} == {401}
    member = new_client()
    member.login("maya")
    assert {member.request(*call).status_code for call in writes} == {403}
    # Le Super Admin n'a pas d'organisation.
    admin = new_client()
    admin.post("/api/auth/login", json={"email": "nora@nexus.test", "password": "Nexus2026!"})
    assert admin.get("/api/members").status_code == 403


def test_directory(sg, new_client, db):
    members = {m["email"].split("@")[0]: m for m in sg.get("/api/members").json()}
    assert set(members) == {"camille", "yanis", "lina", "maya", "louise", "hugo"}
    assert members["camille"]["roles"] == ["member", "org_admin", "project_lead"]
    assert members["yanis"]["roles"] == ["member", "unit_head"]
    assert members["louise"]["status"] == "invited"
    assert members["louise"]["firstName"] is None
    assert members["hugo"]["status"] == "disabled"
    # La recherche porte sur le nom et l'adresse, plusieurs mots possibles.
    assert [m["email"] for m in sg.get("/api/members", params={"search": "yanis"}).json()] == [f"yanis@{DOMAIN}"]
    assert sg.get("/api/members", params={"search": "100%_"}).json() == []
    # Un membre ne voit que les comptes actifs.
    maya = new_client()
    maya.login("maya")
    seen = {m["email"].split("@")[0] for m in maya.get("/api/members").json()}
    assert seen == {"camille", "yanis", "lina", "maya"}


def test_other_organisation_is_invisible(sg, new_client, db):
    other_organisation(new_client)
    stranger = db.scalars(select(User).where(User.email == "sg@mda.test")).one()
    assert "sg@mda.test" not in {m["email"] for m in sg.get("/api/members").json()}
    for method, url in [
        ("POST", f"/api/members/{stranger.id}/invitation"),
        ("POST", f"/api/members/{stranger.id}/disable"),
        ("DELETE", f"/api/members/{stranger.id}"),
    ]:
        response = sg.request(method, url)
        assert (response.status_code, response.json()["code"]) == (404, "member_not_found")
    assert sg.put(f"/api/members/{stranger.id}/org-admin", json={"orgAdmin": True}).status_code == 404


# ── Invitations ──


def test_invite_as_secretary_general(sg, new_client, db, mails):
    response = sg.post("/api/members/invitations", json={"emails": ["nouveau@jci.test"], "orgAdmin": True})
    assert response.status_code == 201
    invited = db.scalars(select(User).where(User.email == "nouveau@jci.test")).one()
    assert invited.is_org_admin and invited.status is AccountStatus.INVITED

    fresh = new_client()
    activated = fresh.post("/api/auth/activation", json=activation(link_token(mails[0][2])))
    assert activated.status_code == 200
    assert "org_admin" in activated.json()["roles"]


def test_resend_invitation(sg, new_client, db, mails):
    louise = user(db, "louise")
    first = sg.post(f"/api/members/{louise.id}/invitation")
    assert first.status_code == 200
    assert first.json()["invitedAt"] is not None
    second = sg.post(f"/api/members/{louise.id}/invitation")
    assert second.status_code == 200
    assert len(mails) == 2 and mails[0][0] == louise.email
    # Seul le dernier lien fonctionne.
    stale = new_client().post("/api/auth/invitation", json={"token": link_token(mails[0][2])})
    assert stale.status_code == 410
    assert new_client().post("/api/auth/invitation", json={"token": link_token(mails[1][2])}).status_code == 200

    already = sg.post(f"/api/members/{user(db, 'maya').id}/invitation")
    assert (already.status_code, already.json()["code"]) == (409, "already_activated")
    assert len(actions(db, "member.invitation_resent")) == 2


# ── Statut ──


def test_disable_and_enable(sg, new_client, db):
    maya = new_client()
    assert maya.login("maya").status_code == 200
    target = user(db, "maya")

    disabled = sg.post(f"/api/members/{target.id}/disable")
    assert (disabled.status_code, disabled.json()["status"]) == (200, "disabled")
    assert maya.get("/api/auth/me").status_code == 401  # déconnectée partout
    assert new_client().login("maya").status_code == 403
    assert sg.post(f"/api/members/{target.id}/disable").status_code == 200  # rien ne change

    enabled = sg.post(f"/api/members/{target.id}/enable")
    assert enabled.json()["status"] == "active"
    assert new_client().login("maya").status_code == 200
    assert len(actions(db, "member.disabled")) == 1
    assert len(actions(db, "member.enabled")) == 1


def test_status_refusals(sg, db):
    me = user(db, "camille")
    for method, url in [("POST", f"/api/members/{me.id}/disable"), ("DELETE", f"/api/members/{me.id}")]:
        response = sg.request(method, url)
        assert (response.status_code, response.json()["code"]) == (409, "self_action")
    invited = sg.post(f"/api/members/{user(db, 'louise').id}/disable")
    assert (invited.status_code, invited.json()["code"]) == (409, "member_invited")


def test_delete_member(sg, new_client, db, mandate):
    yanis = user(db, "yanis")
    session = new_client()
    session.login("yanis")
    db.add(ProjectLeadAssignment(mandate_id=mandate.id, user_id=yanis.id))
    db.commit()

    assert sg.delete(f"/api/members/{yanis.id}").status_code == 204
    db.expire_all()
    assert yanis.deleted_at is not None
    assert db.scalars(select(Commission).where(Commission.officer_id == yanis.id)).all() == []
    assert db.scalars(select(ProjectLeadAssignment).where(ProjectLeadAssignment.user_id == yanis.id)).all() == []
    assert db.scalars(select(UserSession).where(UserSession.user_id == yanis.id)).all() == []
    assert session.get("/api/auth/me").status_code == 401
    assert yanis.email not in {m["email"] for m in sg.get("/api/members").json()}
    assert sg.delete(f"/api/members/{yanis.id}").status_code == 404
    # L'adresse redevient libre.
    assert sg.post("/api/members/invitations", json={"emails": [yanis.email]}).status_code == 201


def test_delete_cancels_invitation(sg, new_client, db, mails):
    louise = user(db, "louise")
    sg.post(f"/api/members/{louise.id}/invitation")
    assert sg.delete(f"/api/members/{louise.id}").status_code == 204
    assert new_client().post("/api/auth/invitation", json={"token": link_token(mails[0][2])}).status_code == 410
    assert db.scalars(select(UserToken).where(UserToken.user_id == louise.id)).all() == []


# ── Rôle de SG (D3) ──


def test_org_admin_role(sg, new_client, db):
    lina = user(db, "lina")
    granted = sg.put(f"/api/members/{lina.id}/org-admin", json={"orgAdmin": True})
    assert granted.status_code == 200
    assert "org_admin" in granted.json()["roles"]
    lina_client = new_client()
    lina_client.login("lina")
    assert lina_client.get(f"/api/mandates/{db.scalars(select(Mandate).where(Mandate.is_active)).one().id}/assignments").status_code == 200

    # Lina retire le rôle à Camille : il reste un SG actif.
    camille = user(db, "camille")
    assert lina_client.put(f"/api/members/{camille.id}/org-admin", json={"orgAdmin": False}).status_code == 200
    assert sg.get("/api/members").status_code == 200  # Camille reste membre…
    assert sg.post("/api/members/invitations", json={"emails": ["x@y.fr"]}).status_code == 403  # …sans être SG

    # Lina est maintenant la seule SG active : elle ne peut ni se retirer le rôle, ni être désactivée.
    alone = lina_client.put(f"/api/members/{lina.id}/org-admin", json={"orgAdmin": False})
    assert (alone.status_code, alone.json()["code"]) == (409, "last_org_admin")
    assert {a.action for a in db.scalars(select(AuditLog).where(AuditLog.action.like("member.org_admin%")))} == {
        "member.org_admin_granted",
        "member.org_admin_revoked",
    }


def test_last_org_admin_cannot_leave(sg, db):
    # Un SG désactivé ou invité ne compte pas : Camille reste la seule SG active.
    db.get(User, user(db, "hugo").id).is_org_admin = True
    db.get(User, user(db, "louise").id).is_org_admin = True
    db.commit()
    camille = user(db, "camille")
    refused = sg.put(f"/api/members/{camille.id}/org-admin", json={"orgAdmin": False})
    assert (refused.status_code, refused.json()["code"]) == (409, "last_org_admin")
    # Retirer son rôle à un SG désactivé reste possible.
    assert sg.put(f"/api/members/{user(db, 'hugo').id}/org-admin", json={"orgAdmin": False}).status_code == 200


# ── Affectations ──


def test_assignments(sg, db, mandate):
    view = sg.get(f"/api/mandates/{mandate.id}/assignments").json()
    assert view["mandateName"] == "2026" and view["isActive"]
    assert len(view["commissions"]) == 9
    yanis, lina, camille = user(db, "yanis"), user(db, "lina"), user(db, "camille")
    officers = {c["name"]: c["officerId"] for c in view["commissions"]}
    assert officers["Communication et Marketing"] == yanis.id
    assert set(view["projectLeadIds"]) == {camille.id, lina.id}
    # Comptes actifs seulement : ni invitée ni désactivé.
    assert {m["email"].split("@")[0] for m in view["members"]} == {"camille", "yanis", "lina", "maya"}


def test_officer_opens_the_monthly_report(sg, new_client, db, mandate):
    maya = user(db, "maya")
    finances = commission(db, mandate, "Finances")
    member = new_client()
    member.login("maya")
    assert member.get("/api/auth/me").json()["commissions"] == []

    response = sg.put(f"/api/commissions/{finances.id}/officer", json={"userId": maya.id})
    assert response.status_code == 200
    assert {c["name"]: c["officerId"] for c in response.json()["commissions"]}["Finances"] == maya.id

    me = member.get("/api/auth/me").json()
    assert "unit_head" in me["roles"]
    assert [c["name"] for c in me["commissions"]] == ["Finances"]

    # Retirer l'officier lui retire le rôle.
    sg.put(f"/api/commissions/{finances.id}/officer", json={"userId": None})
    me = member.get("/api/auth/me").json()
    assert "unit_head" not in me["roles"] and me["commissions"] == []
    assert len(actions(db, "assignment.officer_set")) == 2


def test_officer_refusals(sg, new_client, db, mandate):
    finances = commission(db, mandate, "Finances")
    for name in ("hugo", "louise"):
        refused = sg.put(f"/api/commissions/{finances.id}/officer", json={"userId": user(db, name).id})
        assert refused.status_code == 422
        assert messages(refused) == {"userId": "Seul un compte actif peut recevoir une affectation."}
    unknown = sg.put(f"/api/commissions/{finances.id}/officer", json={"userId": 999999})
    assert messages(unknown) == {"userId": "Ce membre n'existe pas."}
    missing = sg.put("/api/commissions/999999/officer", json={"userId": None})
    assert (missing.status_code, missing.json()["code"]) == (404, "commission_not_found")
    # La commission ou le membre d'une autre organisation.
    other_organisation(new_client)
    stranger = db.scalars(select(User).where(User.email == "sg@mda.test")).one()
    assert sg.put(f"/api/commissions/{finances.id}/officer", json={"userId": stranger.id}).status_code == 422


def test_project_leads(sg, new_client, db, mandate):
    maya = user(db, "maya")
    member = new_client()
    member.login("maya")

    added = sg.post(f"/api/mandates/{mandate.id}/project-leads", json={"userId": maya.id})
    assert added.status_code == 200 and maya.id in added.json()["projectLeadIds"]
    assert "project_lead" in member.get("/api/auth/me").json()["roles"]
    again = sg.post(f"/api/mandates/{mandate.id}/project-leads", json={"userId": maya.id})
    assert again.json()["projectLeadIds"].count(maya.id) == 1

    removed = sg.delete(f"/api/mandates/{mandate.id}/project-leads/{maya.id}")
    assert maya.id not in removed.json()["projectLeadIds"]
    assert "project_lead" not in member.get("/api/auth/me").json()["roles"]
    assert len(actions(db, "assignment.project_lead_added")) == 1
    assert len(actions(db, "assignment.project_lead_removed")) == 1

    refused = sg.post(f"/api/mandates/{mandate.id}/project-leads", json={"userId": user(db, "hugo").id})
    assert refused.status_code == 422


def test_disabled_officer_stays_visible(sg, db, mandate):
    yanis = user(db, "yanis")
    sg.post(f"/api/members/{yanis.id}/disable")
    view = sg.get(f"/api/mandates/{mandate.id}/assignments").json()
    disabled = [m for m in view["members"] if m["id"] == yanis.id]
    assert disabled and disabled[0]["status"] == "disabled"
