"""Procuration (lot 7) : un Word produit à partir du modèle PRO, jamais enregistré comme document.

Seul le journal garde une trace de sa génération (`proxy.generated`). Le document se signe à la
main : NEXUS n'y appose ni signature, ni référence, ni code de vérification.
"""

from dataclasses import dataclass
from datetime import UTC, date, datetime

from sqlalchemy.orm import Session

from app.core import storage
from app.core.errors import ApiException, RuleError
from app.models.configuration import active_mandate, list_meeting_types
from app.models.documents import MONTHS
from app.models.enums import AccountStatus, DocumentType
from app.models.file import StoredFile
from app.models.organisation import Organisation
from app.models.signing import full_name
from app.models.templates import active_templates
from app.models.user import User
from app.models.word import Section, WordContent, WordError, render


@dataclass(frozen=True)
class ProxyRequest:
    beneficiary_id: int
    meeting: str
    meeting_date: date
    place: str | None
    scope: str | None


def day_label(day: date) -> str:
    return f"{day.day} {MONTHS[day.month - 1]} {day.year}"


def _beneficiary(db: Session, giver: User, beneficiary_id: int) -> User:
    beneficiary = db.get(User, beneficiary_id)
    if (
        beneficiary is None
        or beneficiary.organisation_id != giver.organisation_id
        or beneficiary.deleted_at is not None
        or beneficiary.status is not AccountStatus.ACTIVE
    ):
        raise RuleError("Choisissez un membre actif de votre organisation.", "beneficiaryId")
    if beneficiary.id == giver.id:
        raise RuleError("Choisissez un autre membre que vous-même.", "beneficiaryId")
    return beneficiary


def generate_proxy(
    db: Session, giver: User, data: ProxyRequest, *, today: date | None = None
) -> tuple[bytes, User]:
    """Le Word de la procuration et le bénéficiaire. Rien n'est enregistré, hors journal."""
    organisation = db.get(Organisation, giver.organisation_id)
    assert organisation is not None
    if organisation.onboarding_completed_at is None:
        raise ApiException(
            409,
            "La configuration de l'espace n'est pas terminée : le secrétariat doit la finir d'abord.",
            "onboarding_incomplete",
        )
    template = active_templates(db, organisation.id).get(DocumentType.PRO)
    if template is None:
        raise ApiException(
            409,
            "Aucun modèle Word n'est configuré pour la procuration. Prévenez le secrétariat.",
            "template_missing",
        )

    beneficiary = _beneficiary(db, giver, data.beneficiary_id)
    meetings = list_meeting_types(db, organisation.id)
    if meetings and data.meeting.casefold() not in {name.casefold() for name in meetings}:
        raise RuleError("Choisissez un des types de réunion de votre organisation.", "meeting")
    today = today or datetime.now(UTC).date()
    if data.meeting_date < today:
        raise RuleError("Cette réunion a déjà eu lieu.", "meetingDate")

    file = db.get(StoredFile, template.file_id)
    assert file is not None
    content = storage.read(
        provider_name=file.provider,
        public_id=file.public_id,
        resource_type=file.resource_type,
        delivery_type=file.delivery_type,
        mime_type=file.mime_type,
    )
    giver_name, beneficiary_name = full_name(giver), full_name(beneficiary)
    where = f", qui se tiendra à {data.place}" if data.place else ""
    sections = [
        Section(
            "",
            f"Je soussigné(e) {giver_name}, membre de {organisation.name}, donne pouvoir à "
            f"{beneficiary_name}, membre de {organisation.name}, de me représenter à la réunion "
            f"« {data.meeting} » du {day_label(data.meeting_date)}{where}.",
        ),
        Section("Étendue du pouvoir", data.scope)
        if data.scope
        else Section(
            "",
            "Le mandataire pourra prendre part en mon nom aux délibérations et aux votes inscrits "
            "à l'ordre du jour.",
        ),
        Section(
            "",
            f"Fait le {day_label(today)}.\n\n"
            "Signature du mandant, précédée de la mention « Bon pour pouvoir » :\n\n\n\n"
            "Signature du mandataire, précédée de la mention « Bon pour acceptation du pouvoir » :",
        ),
    ]
    mandate = active_mandate(db, organisation.id)
    try:
        word = render(
            content,
            WordContent(
                title="Procuration",
                organisation=organisation.name,
                mandate=mandate.name if mandate else "",
                commission="",
                version=None,
                sections=sections,
                extra={
                    "mandant": giver_name,
                    "mandataire": beneficiary_name,
                    "reunion": data.meeting,
                    "date_reunion": day_label(data.meeting_date),
                    "lieu": data.place or "",
                    "pouvoirs": data.scope or "",
                    "date": day_label(today),
                },
            ),
        )
    except WordError as error:
        raise ApiException(409, f"{error} Prévenez le secrétariat.", "template_invalid") from error
    return word, beneficiary
