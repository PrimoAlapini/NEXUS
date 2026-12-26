"""Membres de l'organisation et affectations du mandat."""

from datetime import datetime

from pydantic import Field

from app.models.access import Role
from app.models.enums import AccountStatus
from app.models.members import Assignments, MemberEntry
from app.models.user import User
from app.views.base import Email, View


class MemberView(View):
    id: int
    # null tant que le compte n'est pas activé.
    first_name: str | None
    last_name: str | None
    email: str
    status: AccountStatus
    # Rôles dans le mandat actif.
    roles: list[Role]
    # Comptes invités : dernier lien envoyé et sa date d'expiration.
    invited_at: datetime | None
    invitation_expires_at: datetime | None

    @classmethod
    def of(cls, entry: MemberEntry) -> "MemberView":
        user, invitation = entry.user, entry.invitation
        return cls(
            id=user.id,
            first_name=user.first_name,
            last_name=user.last_name,
            email=user.email,
            status=user.status,
            roles=entry.roles,
            invited_at=invitation.created_at if invitation else None,
            invitation_expires_at=invitation.expires_at if invitation else None,
        )


class InvitationsInput(View):
    emails: list[Email] = Field(min_length=1, max_length=50)
    # Les comptes invités seront aussi SG.
    org_admin: bool = False


class InvitationsView(View):
    invited: list[str]


class OrgAdminInput(View):
    org_admin: bool


# ── Affectations ──


class AssignableMember(View):
    id: int
    first_name: str | None
    last_name: str | None
    email: str
    status: AccountStatus

    @classmethod
    def of(cls, user: User) -> "AssignableMember":
        return cls.model_validate(user)


class CommissionAssignment(View):
    id: int
    name: str
    # null : non attribuée.
    officer_id: int | None


class AssignmentsView(View):
    mandate_id: int
    mandate_name: str
    is_active: bool
    commissions: list[CommissionAssignment]
    project_lead_ids: list[int]
    members: list[AssignableMember]

    @classmethod
    def of(cls, assignments: Assignments) -> "AssignmentsView":
        mandate = assignments.mandate
        return cls(
            mandate_id=mandate.id,
            mandate_name=mandate.name,
            is_active=mandate.is_active,
            commissions=[CommissionAssignment.model_validate(c) for c in assignments.commissions],
            project_lead_ids=assignments.project_lead_ids,
            members=[AssignableMember.of(user) for user in assignments.members],
        )


class OfficerInput(View):
    # null : retirer l'officier.
    user_id: int | None = Field(default=None, ge=1, le=2**63 - 1)


class ProjectLeadInput(View):
    user_id: int = Field(ge=1, le=2**63 - 1)
