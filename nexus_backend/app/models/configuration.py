"""Configuration d'une organisation par son SG : mandats, commissions, types de réunion, onboarding."""

from dataclasses import dataclass
from datetime import UTC, date, datetime

from sqlalchemy import delete, func, select, update
from sqlalchemy.orm import Session

from app.core.errors import RuleError
from app.models.document import Document
from app.models.enums import AccountStatus
from app.models.mandate import Commission, Mandate, MeetingType
from app.models.organisation import Organisation
from app.models.reference import mandate_code
from app.models.template import DocumentTemplate
from app.models.user import User


def same_name(left: str, right: str) -> bool:
    """Deux noms identiques, sans tenir compte des majuscules ni des espaces autour."""
    return left.strip().casefold() == right.strip().casefold()


# ── Mandats ──


def list_mandates(db: Session, organisation_id: int) -> list[tuple[Mandate, int]]:
    """Mandats du plus récent au plus ancien, avec leur nombre de commissions."""
    count = (
        select(func.count())
        .select_from(Commission)
        .where(Commission.mandate_id == Mandate.id)
        .scalar_subquery()
    )
    rows = db.execute(
        select(Mandate, count)
        .where(Mandate.organisation_id == organisation_id)
        .order_by(Mandate.start_date.desc(), Mandate.id.desc())
    )
    return [(mandate, commissions) for mandate, commissions in rows]


def find_mandate(db: Session, organisation_id: int, mandate_id: int) -> Mandate | None:
    return db.scalars(
        select(Mandate).where(Mandate.id == mandate_id, Mandate.organisation_id == organisation_id)
    ).one_or_none()


def active_mandate(db: Session, organisation_id: int) -> Mandate | None:
    return db.scalars(
        select(Mandate).where(Mandate.organisation_id == organisation_id, Mandate.is_active)
    ).one_or_none()


def _check_mandate(
    db: Session, organisation_id: int, name: str, start: date, end: date, mandate_id: int | None
) -> None:
    if end <= start:
        raise RuleError("La date de fin doit être après la date de début.", "endDate")
    try:
        code = mandate_code(name)
    except ValueError:
        raise RuleError("Le nom doit contenir au moins une lettre ou un chiffre.", "name") from None
    others = db.scalars(
        select(Mandate).where(Mandate.organisation_id == organisation_id, Mandate.id != mandate_id)
    )
    for other in others:
        if same_name(other.name, name):
            raise RuleError("Un mandat porte déjà ce nom.", "name")
        if mandate_code(other.name) == code:
            raise RuleError(
                f"Ce nom donnerait la même référence que le mandat « {other.name} » ({code}).",
                "name",
            )


def create_mandate(
    db: Session, organisation_id: int, name: str, start: date, end: date
) -> Mandate:
    """Le premier mandat d'une organisation devient le mandat actif."""
    _check_mandate(db, organisation_id, name, start, end, None)
    mandate = Mandate(
        organisation_id=organisation_id,
        name=name,
        start_date=start,
        end_date=end,
        is_active=active_mandate(db, organisation_id) is None,
    )
    db.add(mandate)
    db.flush()
    return mandate


def update_mandate(db: Session, mandate: Mandate, name: str, start: date, end: date) -> None:
    _check_mandate(db, mandate.organisation_id, name, start, end, mandate.id)
    if mandate_code(name) != mandate_code(mandate.name) and db.scalar(
        select(Document.id).where(Document.mandate_id == mandate.id, Document.reference.is_not(None))
    ):
        raise RuleError(
            "Ce mandat a déjà des documents signés : son nom ne peut plus changer de code.", "name"
        )
    mandate.name, mandate.start_date, mandate.end_date = name, start, end


def activate_mandate(db: Session, mandate: Mandate) -> None:
    """Un seul mandat actif : l'ancien est désactivé d'abord (index unique partiel)."""
    if mandate.is_active:
        return
    db.execute(
        update(Mandate)
        .where(Mandate.organisation_id == mandate.organisation_id, Mandate.is_active)
        .values(is_active=False)
    )
    db.flush()
    mandate.is_active = True


# ── Commissions ──


def list_commissions(db: Session, mandate: Mandate) -> list[Commission]:
    return list(
        db.scalars(
            select(Commission)
            .where(Commission.mandate_id == mandate.id)
            .order_by(Commission.position, Commission.id)
        )
    )


def save_commissions(db: Session, mandate: Mandate, wanted: list[tuple[int | None, str]]) -> None:
    """Remplace la liste par `wanted` (identifiant ou None pour une nouvelle, nom), dans l'ordre.

    Une commission gardée conserve son officier. Une commission qui a des documents ne peut pas
    être supprimée (décision D4).
    """
    for index, (_, name) in enumerate(wanted):
        if any(same_name(name, other) for _, other in wanted[:index]):
            raise RuleError(f"La commission « {name} » apparaît deux fois.", f"commissions.{index}.name")

    current = {commission.id: commission for commission in list_commissions(db, mandate)}
    kept = {commission_id for commission_id, _ in wanted if commission_id is not None}
    if unknown := kept - current.keys():
        raise RuleError(f"Commission inconnue dans ce mandat : {min(unknown)}.", "commissions")

    removed = [commission for key, commission in current.items() if key not in kept]
    used = db.scalars(
        select(Commission.name)
        .join(Document, Document.commission_id == Commission.id)
        .where(Commission.id.in_([commission.id for commission in removed]))
        .order_by(Commission.position)
        .limit(1)
    ).first()
    if used:
        raise RuleError(
            f"La commission « {used} » a déjà des documents : elle ne peut pas être supprimée.",
            code="commission_in_use",
        )
    if removed:
        db.execute(delete(Commission).where(Commission.id.in_([c.id for c in removed])))

    # Noms provisoires d'abord : deux commissions peuvent échanger leurs noms (contrainte unique).
    for commission_id in kept:
        current[commission_id].name = f"\x1f{commission_id}"
    db.flush()
    for position, (commission_id, name) in enumerate(wanted):
        if commission_id is None:
            db.add(Commission(mandate_id=mandate.id, name=name, position=position))
        else:
            current[commission_id].name = name
            current[commission_id].position = position
    db.flush()


# ── Types de réunion ──


def list_meeting_types(db: Session, organisation_id: int) -> list[str]:
    return list(
        db.scalars(
            select(MeetingType.name)
            .where(MeetingType.organisation_id == organisation_id)
            .order_by(MeetingType.position, MeetingType.id)
        )
    )


def replace_meeting_types(db: Session, organisation_id: int, names: list[str]) -> None:
    """Les doublons (sans tenir compte des majuscules) ne sont gardés qu'une fois."""
    unique: list[str] = []
    for name in names:
        if not any(same_name(name, kept) for kept in unique):
            unique.append(name)
    db.execute(delete(MeetingType).where(MeetingType.organisation_id == organisation_id))
    db.flush()
    db.add_all(
        MeetingType(organisation_id=organisation_id, name=name, position=position)
        for position, name in enumerate(unique)
    )
    db.flush()


# ── Onboarding ──


@dataclass(frozen=True)
class Onboarding:
    completed: bool
    has_active_mandate: bool
    commissions: int
    templates: int
    # Comptes de l'organisation autres que les SG, invités compris.
    members: int

    @property
    def missing(self) -> list[str]:
        """Ce qui manque pour terminer : les modèles et les membres peuvent attendre."""
        missing = []
        if not self.has_active_mandate:
            missing.append("un mandat actif")
        if self.commissions == 0:
            missing.append("au moins une commission dans le mandat actif")
        return missing

    @property
    def step(self) -> str:
        """Étape où reprendre : identité, mandat, commissions ou modèles."""
        if not self.has_active_mandate:
            return "identite"
        if self.commissions == 0:
            return "commissions"
        return "gabarits"


def onboarding_of(db: Session, organisation: Organisation) -> Onboarding:
    mandate = active_mandate(db, organisation.id)
    commissions = (
        db.scalar(select(func.count()).select_from(Commission).where(Commission.mandate_id == mandate.id))
        if mandate
        else 0
    )
    templates = db.scalar(
        select(func.count())
        .select_from(DocumentTemplate)
        .where(DocumentTemplate.organisation_id == organisation.id, DocumentTemplate.is_active)
    )
    members = db.scalar(
        select(func.count())
        .select_from(User)
        .where(
            User.organisation_id == organisation.id,
            User.deleted_at.is_(None),
            User.is_org_admin.is_(False),
            User.status != AccountStatus.DISABLED,
        )
    )
    return Onboarding(
        completed=organisation.onboarding_completed_at is not None,
        has_active_mandate=mandate is not None,
        commissions=commissions or 0,
        templates=templates or 0,
        members=members or 0,
    )


def complete_onboarding(db: Session, organisation: Organisation) -> Onboarding:
    state = onboarding_of(db, organisation)
    if state.missing:
        raise RuleError(
            "Pour terminer, il faut " + " et ".join(state.missing) + ".", code="onboarding_incomplete"
        )
    if organisation.onboarding_completed_at is None:
        organisation.onboarding_completed_at = datetime.now(UTC)
    return onboarding_of(db, organisation)
