"""Les organisations vues par le Super Admin : fiche, création, désactivation, suppression."""

from collections.abc import Iterable
from dataclasses import dataclass
from datetime import UTC, datetime
from enum import StrEnum

from sqlalchemy import delete, func, select, update
from sqlalchemy.orm import Session

from app.models.credentials import issue_token
from app.models.document import Document
from app.models.enums import AccountStatus, OrganisationStatus, TokenPurpose
from app.models.organisation import Organisation
from app.models.user import User, UserSession, UserToken


class PlatformStatus(StrEnum):
    PENDING = "pending"  # Aucun SG n'a encore activé son compte.
    ACTIVE = "active"
    DISABLED = "disabled"


@dataclass(frozen=True)
class OrganisationOverview:
    organisation: Organisation
    # S'il y a plusieurs SG : le premier dont le compte est actif, sinon le plus ancien.
    sg: User | None
    # Dernier lien d'activation envoyé au SG.
    invitation: UserToken | None
    # Comptes actifs, SG compris.
    members: int
    # Documents signés au moins une fois (la référence est attribuée à la signature).
    signed_documents: int

    @property
    def status(self) -> PlatformStatus:
        if self.organisation.status is OrganisationStatus.DISABLED:
            return PlatformStatus.DISABLED
        if self.sg is None or self.sg.status is AccountStatus.INVITED:
            return PlatformStatus.PENDING
        return PlatformStatus.ACTIVE


# Compte actif d'abord, puis désactivé, puis invité.
_SG_ORDER = {AccountStatus.ACTIVE: 0, AccountStatus.DISABLED: 1, AccountStatus.INVITED: 2}


def _overviews(db: Session, organisations: Iterable[Organisation]) -> list[OrganisationOverview]:
    organisations = list(organisations)
    ids = [organisation.id for organisation in organisations]

    sgs: dict[int | None, User] = {}
    admins = db.scalars(
        select(User).where(
            User.organisation_id.in_(ids), User.is_org_admin, User.deleted_at.is_(None)
        )
    )
    for user in sorted(admins, key=lambda u: (_SG_ORDER[u.status], u.id)):
        sgs.setdefault(user.organisation_id, user)

    invitations = {
        token.user_id: token
        for token in db.scalars(
            select(UserToken)
            .where(
                UserToken.user_id.in_([sg.id for sg in sgs.values()]),
                UserToken.purpose == TokenPurpose.ACTIVATION,
            )
            .order_by(UserToken.id)
        )
    }
    members = dict(
        db.execute(
            select(User.organisation_id, func.count())
            .where(
                User.organisation_id.in_(ids),
                User.status == AccountStatus.ACTIVE,
                User.deleted_at.is_(None),
            )
            .group_by(User.organisation_id)
        ).all()
    )
    signed = dict(
        db.execute(
            select(Document.organisation_id, func.count())
            .where(Document.organisation_id.in_(ids), Document.reference.is_not(None))
            .group_by(Document.organisation_id)
        ).all()
    )

    return [
        OrganisationOverview(
            organisation=organisation,
            sg=(sg := sgs.get(organisation.id)),
            invitation=invitations.get(sg.id) if sg else None,
            members=members.get(organisation.id, 0),
            signed_documents=signed.get(organisation.id, 0),
        )
        for organisation in organisations
    ]


def list_organisations(db: Session) -> list[OrganisationOverview]:
    return _overviews(
        db,
        db.scalars(
            select(Organisation)
            .where(Organisation.deleted_at.is_(None))
            .order_by(func.lower(Organisation.name), Organisation.id)
        ),
    )


def find_organisation(db: Session, organisation_id: int) -> Organisation | None:
    return db.scalars(
        select(Organisation).where(
            Organisation.id == organisation_id, Organisation.deleted_at.is_(None)
        )
    ).one_or_none()


def overview_of(db: Session, organisation: Organisation) -> OrganisationOverview:
    return _overviews(db, [organisation])[0]


def creation_conflicts(db: Session, code: str, sg_email: str) -> dict[str, str]:
    """Ce qui est déjà pris, par champ du formulaire de création."""
    conflicts = {}
    if db.scalar(
        select(Organisation.id).where(Organisation.code == code, Organisation.deleted_at.is_(None))
    ):
        conflicts["code"] = "Ce code est déjà utilisé par une autre organisation."
    if db.scalar(select(User.id).where(User.email == sg_email, User.deleted_at.is_(None))):
        conflicts["sgEmail"] = "Un compte NEXUS existe déjà avec cette adresse."
    return conflicts


def create_organisation(
    db: Session, *, name: str, code: str, sg_email: str, created_by: User
) -> tuple[Organisation, User, str]:
    """Crée l'espace et son SG invité. Renvoie aussi le jeton du lien d'activation."""
    organisation = Organisation(name=name, code=code, created_by_id=created_by.id)
    db.add(organisation)
    db.flush()
    sg = User(
        organisation_id=organisation.id,
        email=sg_email,
        status=AccountStatus.INVITED,
        is_org_admin=True,
        invited_by_id=created_by.id,
    )
    db.add(sg)
    db.flush()
    return organisation, sg, issue_token(db, sg, TokenPurpose.ACTIVATION)


def _close_sessions(db: Session, organisation: Organisation) -> None:
    members = select(User.id).where(User.organisation_id == organisation.id)
    db.execute(delete(UserSession).where(UserSession.user_id.in_(members)))


def disable_organisation(db: Session, organisation: Organisation) -> None:
    """Plus aucune connexion possible ; les sessions ouvertes sont fermées."""
    organisation.status = OrganisationStatus.DISABLED
    _close_sessions(db, organisation)


def enable_organisation(organisation: Organisation) -> None:
    organisation.status = OrganisationStatus.ACTIVE


def delete_organisation(db: Session, organisation: Organisation) -> None:
    """Suppression logique de l'espace et de ses comptes : le code et les e-mails sont libérés."""
    now = datetime.now(UTC)
    organisation.deleted_at = now
    db.execute(
        update(User)
        .where(User.organisation_id == organisation.id, User.deleted_at.is_(None))
        .values(deleted_at=now)
    )
    _close_sessions(db, organisation)
