"""Droits d'un compte : rôles calculés (docs/architecture-bdd.md §2.1), mandat et commissions."""

from dataclasses import dataclass
from enum import StrEnum

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.enums import AccountStatus, OrganisationStatus
from app.models.mandate import Commission, Mandate, ProjectLeadAssignment
from app.models.user import User


class Role(StrEnum):
    SUPER_ADMIN = "super_admin"
    ORG_ADMIN = "org_admin"  # Secrétaire Général
    UNIT_HEAD = "unit_head"  # Officier
    PROJECT_LEAD = "project_lead"  # Directeur de projet
    MEMBER = "member"


@dataclass(frozen=True)
class Access:
    roles: list[Role]
    # Mandat actif de l'organisation, s'il y en a un.
    mandate: Mandate | None
    # Commissions dont le compte est l'officier dans le mandat actif.
    commissions: list[Commission]


def is_blocked(user: User) -> bool:
    """Compte ou organisation désactivé ou supprimé : aucune connexion possible."""
    organisation = user.organisation
    return (
        user.deleted_at is not None
        or user.status is AccountStatus.DISABLED
        or (
            organisation is not None
            and (
                organisation.deleted_at is not None
                or organisation.status is OrganisationStatus.DISABLED
            )
        )
    )


def access_of(db: Session, user: User) -> Access:
    if user.is_super_admin:
        return Access([Role.SUPER_ADMIN], None, [])

    roles = [Role.MEMBER]
    if user.is_org_admin:
        roles.append(Role.ORG_ADMIN)

    mandate = db.scalars(
        select(Mandate).where(Mandate.organisation_id == user.organisation_id, Mandate.is_active)
    ).one_or_none()
    if mandate is None:
        return Access(roles, None, [])

    commissions = list(
        db.scalars(
            select(Commission)
            .where(Commission.mandate_id == mandate.id, Commission.officer_id == user.id)
            .order_by(Commission.position, Commission.id)
        )
    )
    if commissions:
        roles.append(Role.UNIT_HEAD)

    is_project_lead = db.scalar(
        select(ProjectLeadAssignment.id).where(
            ProjectLeadAssignment.mandate_id == mandate.id,
            ProjectLeadAssignment.user_id == user.id,
        )
    )
    if is_project_lead is not None:
        roles.append(Role.PROJECT_LEAD)

    return Access(roles, mandate, commissions)
