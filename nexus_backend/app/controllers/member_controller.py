"""Membres de l'organisation : annuaire, invitations, statut, rôle de SG ; affectations du mandat."""

from typing import Annotated

from fastapi import APIRouter, BackgroundTasks, Depends, Path, Query, Request, Response

from app.controllers.mandate_controller import Target
from app.core.auth import Current, CurrentAccount, DbSession, client_ip, require_roles
from app.core.mail import send_activation_mail
from app.models.access import Role
from app.models.journal import log_action
from app.models.members import (
    add_project_lead,
    assignments_of,
    delete_member,
    disable_member,
    enable_member,
    entry_of,
    find_commission,
    find_member,
    invite_members,
    list_members,
    remove_project_lead,
    resend_invitation,
    set_officer,
    set_org_admin,
)
from app.models.organisation import Organisation
from app.models.user import User
from app.views.members import (
    AssignmentsView,
    InvitationsInput,
    InvitationsView,
    MemberView,
    OfficerInput,
    OrgAdminInput,
    ProjectLeadInput,
)

router = APIRouter(tags=["membres"])

Secretariat = Annotated[CurrentAccount, Depends(require_roles(Role.ORG_ADMIN))]
Id = Annotated[int, Path(ge=1, le=2**63 - 1)]


def _organisation_name(db: DbSession, current: CurrentAccount) -> str:
    organisation = db.get(Organisation, current.organisation_id)
    assert organisation is not None
    return organisation.name


def _log(db: DbSession, request: Request, current: CurrentAccount, action: str, target: User, **data) -> None:
    log_action(db, action, actor=current.user, ip_address=client_ip(request), target=target, data=data or None)


# ── Annuaire ──


@router.get("/members")
def index(
    current: Current, db: DbSession, search: Annotated[str, Query(max_length=100)] = ""
) -> list[MemberView]:
    """Tous les comptes pour le SG ; les autres membres ne voient que les comptes actifs."""
    entries = list_members(
        db,
        current.organisation_id,
        search=search,
        only_active=Role.ORG_ADMIN not in current.access.roles,
    )
    return [MemberView.of(entry) for entry in entries]


@router.post("/members/invitations", status_code=201)
def invite(
    data: InvitationsInput,
    request: Request,
    tasks: BackgroundTasks,
    current: Secretariat,
    db: DbSession,
) -> InvitationsView:
    """Invite une ou plusieurs adresses ; tout ou rien si l'une est refusée."""
    name = _organisation_name(db, current)
    invited = invite_members(db, current.organisation_id, data.emails, current.user, org_admin=data.org_admin)
    for user, token in invited:
        _log(db, request, current, "member.invited", user, **({"orgAdmin": True} if data.org_admin else {}))
        tasks.add_task(send_activation_mail, user.email, name, token)
    db.commit()
    return InvitationsView(invited=[user.email for user, _ in invited])


@router.post("/members/{user_id}/invitation")
def resend(
    user_id: Id, request: Request, tasks: BackgroundTasks, current: Secretariat, db: DbSession
) -> MemberView:
    user = find_member(db, current.organisation_id, user_id)
    token = resend_invitation(db, user)
    _log(db, request, current, "member.invitation_resent", user)
    tasks.add_task(send_activation_mail, user.email, _organisation_name(db, current), token)
    db.commit()
    return MemberView.of(entry_of(db, user))


@router.post("/members/{user_id}/disable")
def disable(user_id: Id, request: Request, current: Secretariat, db: DbSession) -> MemberView:
    user = find_member(db, current.organisation_id, user_id)
    if disable_member(db, user, current.user):
        _log(db, request, current, "member.disabled", user)
        db.commit()
    return MemberView.of(entry_of(db, user))


@router.post("/members/{user_id}/enable")
def enable(user_id: Id, request: Request, current: Secretariat, db: DbSession) -> MemberView:
    user = find_member(db, current.organisation_id, user_id)
    if enable_member(user):
        _log(db, request, current, "member.enabled", user)
        db.commit()
    return MemberView.of(entry_of(db, user))


@router.delete("/members/{user_id}", status_code=204)
def remove(user_id: Id, request: Request, current: Secretariat, db: DbSession) -> Response:
    user = find_member(db, current.organisation_id, user_id)
    delete_member(db, user, current.user)
    _log(db, request, current, "member.deleted", user)
    db.commit()
    return Response(status_code=204)


@router.put("/members/{user_id}/org-admin")
def org_admin(
    user_id: Id, data: OrgAdminInput, request: Request, current: Secretariat, db: DbSession
) -> MemberView:
    """Donne ou retire le rôle de SG (D3 : il reste toujours au moins un SG actif)."""
    user = find_member(db, current.organisation_id, user_id)
    if set_org_admin(db, user, data.org_admin):
        action = "member.org_admin_granted" if data.org_admin else "member.org_admin_revoked"
        _log(db, request, current, action, user)
        db.commit()
    return MemberView.of(entry_of(db, user))


# ── Affectations ──


@router.get("/mandates/{mandate_id}/assignments")
def assignments(mandate: Target, current: Secretariat, db: DbSession) -> AssignmentsView:
    return AssignmentsView.of(assignments_of(db, mandate))


@router.put("/commissions/{commission_id}/officer")
def officer(
    commission_id: Id, data: OfficerInput, request: Request, current: Secretariat, db: DbSession
) -> AssignmentsView:
    """Nomme l'officier d'une commission (`userId: null` pour la laisser sans officier)."""
    commission = find_commission(db, current.organisation_id, commission_id)
    previous = commission.officer_id
    user = set_officer(db, commission, data.user_id)
    if previous != commission.officer_id:
        log_action(
            db,
            "assignment.officer_set",
            actor=current.user,
            ip_address=client_ip(request),
            target=user or db.get(User, previous),
            data={"commissionId": commission.id, "mandateId": commission.mandate_id, "officerId": commission.officer_id},
        )
        db.commit()
    return AssignmentsView.of(assignments_of(db, commission.mandate))


@router.post("/mandates/{mandate_id}/project-leads")
def add_lead(
    mandate: Target, data: ProjectLeadInput, request: Request, current: Secretariat, db: DbSession
) -> AssignmentsView:
    user = add_project_lead(db, mandate, data.user_id)
    if user is not None:
        _log(db, request, current, "assignment.project_lead_added", user, mandateId=mandate.id)
        db.commit()
    return AssignmentsView.of(assignments_of(db, mandate))


@router.delete("/mandates/{mandate_id}/project-leads/{user_id}")
def remove_lead(
    mandate: Target, user_id: Id, request: Request, current: Secretariat, db: DbSession
) -> AssignmentsView:
    if remove_project_lead(db, mandate, user_id):
        user = db.get(User, user_id)
        log_action(
            db,
            "assignment.project_lead_removed",
            actor=current.user,
            ip_address=client_ip(request),
            target=user,
            data={"mandateId": mandate.id},
        )
        db.commit()
    return AssignmentsView.of(assignments_of(db, mandate))
