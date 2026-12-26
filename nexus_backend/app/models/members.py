"""Membres d'une organisation : annuaire, invitations, statut, rôle de SG et affectations du mandat."""

from dataclasses import dataclass
from datetime import UTC, datetime

from sqlalchemy import delete, func, or_, select, update
from sqlalchemy.orm import Session

from app.core.errors import ApiException, RuleError
from app.models.access import Role
from app.models.credentials import close_user_sessions, issue_token
from app.models.enums import AccountStatus, TokenPurpose
from app.models.mandate import Commission, Mandate, ProjectLeadAssignment
from app.models.organisation import Organisation
from app.models.user import User, UserToken


def member_not_found() -> ApiException:
    return ApiException(404, "Ce membre n'existe pas.", "member_not_found")


# ── Annuaire ──


@dataclass(frozen=True)
class MemberEntry:
    user: User
    roles: list[Role]
    # Dernier lien d'activation envoyé (comptes invités seulement).
    invitation: UserToken | None


def _active_mandate_id(db: Session, organisation_id: int) -> int | None:
    return db.scalar(
        select(Mandate.id).where(Mandate.organisation_id == organisation_id, Mandate.is_active)
    )


def list_members(
    db: Session, organisation_id: int, *, search: str = "", only_active: bool = False
) -> list[MemberEntry]:
    """Comptes non supprimés de l'organisation, par nom puis adresse. Rôles du mandat actif."""
    statement = select(User).where(User.organisation_id == organisation_id, User.deleted_at.is_(None))
    if only_active:
        statement = statement.where(User.status == AccountStatus.ACTIVE)
    words = search.split()
    for word in words:
        pattern = "%" + word.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_") + "%"
        statement = statement.where(
            or_(
                User.email.ilike(pattern, escape="\\"),
                User.first_name.ilike(pattern, escape="\\"),
                User.last_name.ilike(pattern, escape="\\"),
            )
        )
    users = list(
        db.scalars(
            statement.order_by(
                func.lower(User.last_name).nulls_last(), func.lower(User.first_name), User.email
            )
        )
    )
    ids = [user.id for user in users]

    mandate_id = _active_mandate_id(db, organisation_id)
    officers: set[int] = set()
    leads: set[int] = set()
    if mandate_id is not None and ids:
        officers = set(
            db.scalars(
                select(Commission.officer_id).where(
                    Commission.mandate_id == mandate_id, Commission.officer_id.in_(ids)
                )
            )
        )
        leads = set(
            db.scalars(
                select(ProjectLeadAssignment.user_id).where(
                    ProjectLeadAssignment.mandate_id == mandate_id,
                    ProjectLeadAssignment.user_id.in_(ids),
                )
            )
        )

    invited = [user.id for user in users if user.status is AccountStatus.INVITED]
    invitations = {
        token.user_id: token
        for token in db.scalars(
            select(UserToken)
            .where(UserToken.user_id.in_(invited), UserToken.purpose == TokenPurpose.ACTIVATION)
            .order_by(UserToken.id)
        )
    } if invited else {}

    entries = []
    for user in users:
        roles = [Role.MEMBER]
        if user.is_org_admin:
            roles.append(Role.ORG_ADMIN)
        if user.id in officers:
            roles.append(Role.UNIT_HEAD)
        if user.id in leads:
            roles.append(Role.PROJECT_LEAD)
        entries.append(MemberEntry(user, roles, invitations.get(user.id)))
    return entries


def find_member(db: Session, organisation_id: int, user_id: int) -> User:
    user = db.get(User, user_id)
    if user is None or user.organisation_id != organisation_id or user.deleted_at is not None:
        raise member_not_found()
    return user


def entry_of(db: Session, user: User) -> MemberEntry:
    assert user.organisation_id is not None
    return next(e for e in list_members(db, user.organisation_id) if e.user.id == user.id)


# ── Invitations ──


def invite_members(
    db: Session, organisation_id: int, emails: list[str], invited_by: User, *, org_admin: bool = False
) -> list[tuple[User, str]]:
    """Crée les comptes invités. Renvoie chaque compte et le jeton de son lien d'activation.

    Tout ou rien : si une adresse est refusée, aucune invitation n'est créée.
    """
    lowered = [email.lower() for email in emails]
    for index, email in enumerate(lowered):
        if email in lowered[:index]:
            raise RuleError("Cette adresse est déjà dans la liste.", f"emails.{index}")
    taken = {
        email.lower()
        for email in db.scalars(
            select(User.email).where(User.email.in_(emails), User.deleted_at.is_(None))
        )
    }
    for index, email in enumerate(lowered):
        if email in taken:
            raise RuleError("Un compte NEXUS existe déjà avec cette adresse.", f"emails.{index}")

    invited = []
    for email in emails:
        user = User(
            organisation_id=organisation_id,
            email=email,
            status=AccountStatus.INVITED,
            is_org_admin=org_admin,
            invited_by_id=invited_by.id,
        )
        db.add(user)
        db.flush()
        invited.append((user, issue_token(db, user, TokenPurpose.ACTIVATION)))
    return invited


def resend_invitation(db: Session, user: User) -> str:
    """Nouveau lien d'activation ; le précédent ne fonctionne plus."""
    if user.status is not AccountStatus.INVITED:
        raise ApiException(409, "Ce membre a déjà activé son compte.", "already_activated")
    return issue_token(db, user, TokenPurpose.ACTIVATION)


# ── Statut et rôle de SG (décision D3 : toujours au moins un SG actif) ──


def _lock_organisation(db: Session, organisation_id: int) -> None:
    """Verrou sur l'organisation : deux SG ne peuvent pas se retirer le rôle en même temps."""
    db.execute(select(Organisation.id).where(Organisation.id == organisation_id).with_for_update())


def _check_not_last_org_admin(db: Session, user: User) -> None:
    if not (user.is_org_admin and user.status is AccountStatus.ACTIVE):
        return
    others = db.scalar(
        select(func.count()).where(
            User.organisation_id == user.organisation_id,
            User.id != user.id,
            User.is_org_admin,
            User.status == AccountStatus.ACTIVE,
            User.deleted_at.is_(None),
        )
    )
    if not others:
        raise ApiException(
            409,
            "L'organisation doit garder au moins un Secrétaire Général actif. Nommez-en un autre d'abord.",
            "last_org_admin",
        )


def _check_not_self(user: User, actor: User, action: str) -> None:
    if user.id == actor.id:
        raise ApiException(409, f"Vous ne pouvez pas {action} votre propre compte.", "self_action")


def disable_member(db: Session, user: User, actor: User) -> bool:
    """Désactive et déconnecte partout. Renvoie False si rien ne change."""
    _check_not_self(user, actor, "désactiver")
    if user.status is AccountStatus.DISABLED:
        return False
    if user.status is AccountStatus.INVITED:
        raise ApiException(
            409,
            "Ce compte n'est pas encore activé : supprimez l'invitation à la place.",
            "member_invited",
        )
    _lock_organisation(db, user.organisation_id)
    _check_not_last_org_admin(db, user)
    user.status = AccountStatus.DISABLED
    close_user_sessions(db, user.id)
    return True


def enable_member(user: User) -> bool:
    if user.status is not AccountStatus.DISABLED:
        return False
    user.status = AccountStatus.ACTIVE
    return True


def delete_member(db: Session, user: User, actor: User) -> None:
    """Suppression logique : l'adresse redevient libre, les documents restent en base.

    Le compte perd ses affectations, ses sessions et ses liens en attente.
    """
    _check_not_self(user, actor, "supprimer")
    _lock_organisation(db, user.organisation_id)
    _check_not_last_org_admin(db, user)
    user.deleted_at = datetime.now(UTC)
    close_user_sessions(db, user.id)
    db.execute(delete(UserToken).where(UserToken.user_id == user.id, UserToken.used_at.is_(None)))
    db.execute(update(Commission).where(Commission.officer_id == user.id).values(officer_id=None))
    db.execute(delete(ProjectLeadAssignment).where(ProjectLeadAssignment.user_id == user.id))


def set_org_admin(db: Session, user: User, value: bool) -> bool:
    """Donne ou retire le rôle de SG. Renvoie False si rien ne change."""
    if user.is_org_admin == value:
        return False
    if not value:
        _lock_organisation(db, user.organisation_id)
        _check_not_last_org_admin(db, user)
    user.is_org_admin = value
    return True


# ── Affectations d'un mandat ──


@dataclass(frozen=True)
class Assignments:
    mandate: Mandate
    commissions: list[Commission]
    project_lead_ids: list[int]
    # Comptes actifs, plus les comptes affectés même s'ils ne le sont plus (désactivés).
    members: list[User]


def assignments_of(db: Session, mandate: Mandate) -> Assignments:
    commissions = list(
        db.scalars(
            select(Commission)
            .where(Commission.mandate_id == mandate.id)
            .order_by(Commission.position, Commission.id)
        )
    )
    lead_ids = list(
        db.scalars(
            select(ProjectLeadAssignment.user_id)
            .where(ProjectLeadAssignment.mandate_id == mandate.id)
            .order_by(ProjectLeadAssignment.id)
        )
    )
    assigned = {c.officer_id for c in commissions if c.officer_id is not None} | set(lead_ids)
    members = list(
        db.scalars(
            select(User)
            .where(
                User.organisation_id == mandate.organisation_id,
                User.deleted_at.is_(None),
                or_(User.status == AccountStatus.ACTIVE, User.id.in_(assigned)),
            )
            .order_by(func.lower(User.last_name).nulls_last(), func.lower(User.first_name), User.email)
        )
    )
    return Assignments(mandate, commissions, lead_ids, members)


def _assignable(db: Session, organisation_id: int, user_id: int) -> User:
    user = db.get(User, user_id)
    if user is None or user.organisation_id != organisation_id or user.deleted_at is not None:
        raise RuleError("Ce membre n'existe pas.", "userId")
    if user.status is not AccountStatus.ACTIVE:
        raise RuleError("Seul un compte actif peut recevoir une affectation.", "userId")
    return user


def find_commission(db: Session, organisation_id: int, commission_id: int) -> Commission:
    commission = db.get(Commission, commission_id)
    if commission is None or commission.mandate.organisation_id != organisation_id:
        raise ApiException(404, "Cette commission n'existe pas.", "commission_not_found")
    return commission


def set_officer(db: Session, commission: Commission, user_id: int | None) -> User | None:
    """Nomme l'officier de la commission (None : personne). Un officier peut en tenir plusieurs."""
    user = None
    if user_id is not None:
        user = _assignable(db, commission.mandate.organisation_id, user_id)
    commission.officer_id = user.id if user else None
    return user


def add_project_lead(db: Session, mandate: Mandate, user_id: int) -> User | None:
    """Déclare un Directeur de projet. Renvoie None s'il l'était déjà."""
    user = _assignable(db, mandate.organisation_id, user_id)
    exists = db.scalar(
        select(ProjectLeadAssignment.id).where(
            ProjectLeadAssignment.mandate_id == mandate.id, ProjectLeadAssignment.user_id == user.id
        )
    )
    if exists is not None:
        return None
    db.add(ProjectLeadAssignment(mandate_id=mandate.id, user_id=user.id))
    db.flush()
    return user


def remove_project_lead(db: Session, mandate: Mandate, user_id: int) -> bool:
    result = db.execute(
        delete(ProjectLeadAssignment).where(
            ProjectLeadAssignment.mandate_id == mandate.id, ProjectLeadAssignment.user_id == user_id
        )
    )
    return result.rowcount > 0
