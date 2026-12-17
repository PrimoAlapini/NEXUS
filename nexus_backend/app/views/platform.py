"""Espace du Super Admin : les organisations clientes."""

from datetime import datetime
from typing import Annotated

from pydantic import AfterValidator, StringConstraints

from app.models.enums import AccountStatus
from app.models.platform import OrganisationOverview, PlatformStatus
from app.views.base import Email, View, check_printable


def _check_code(value: str) -> str:
    if not (3 <= len(value) <= 12 and value.isascii() and value.isalnum()):
        raise ValueError("De 3 à 12 lettres sans accent ou chiffres, sans espace.")
    return value


OrganisationName = Annotated[
    str,
    StringConstraints(strip_whitespace=True, min_length=1, max_length=150),
    AfterValidator(check_printable),
]
# La base accepte de 2 à 20 caractères ; on est plus strict à la création.
OrganisationCode = Annotated[
    str,
    StringConstraints(strip_whitespace=True, to_upper=True, min_length=1),
    AfterValidator(_check_code),
]


class NewOrganisationInput(View):
    name: OrganisationName
    code: OrganisationCode
    sg_email: Email


class SgView(View):
    # Null tant que le compte n'est pas activé.
    name: str | None
    email: str
    status: AccountStatus
    # Dernier lien d'activation envoyé ; null s'il n'y en a jamais eu.
    invited_at: datetime | None
    invitation_expires_at: datetime | None


class PlatformOrganisationView(View):
    id: int
    name: str
    code: str
    status: PlatformStatus
    onboarding_completed: bool
    sg: SgView | None
    members: int
    signed_documents: int
    created_at: datetime

    @classmethod
    def of(cls, overview: OrganisationOverview) -> "PlatformOrganisationView":
        organisation, sg, invitation = overview.organisation, overview.sg, overview.invitation
        return cls(
            id=organisation.id,
            name=organisation.name,
            code=organisation.code,
            status=overview.status,
            onboarding_completed=organisation.onboarding_completed_at is not None,
            sg=SgView(
                name=" ".join(filter(None, [sg.first_name, sg.last_name])) or None,
                email=sg.email,
                status=sg.status,
                invited_at=invitation.created_at if invitation else None,
                invitation_expires_at=invitation.expires_at if invitation else None,
            )
            if sg
            else None,
            members=overview.members,
            signed_documents=overview.signed_documents,
            created_at=organisation.created_at,
        )
