from typing import Annotated

from pydantic import StringConstraints

from app.models.access import Access, Role
from app.models.credentials import PASSWORD_MAX_LENGTH
from app.models.enums import AccountStatus, OrganisationStatus
from app.models.user import User
from app.views.base import Email, Name, View

# Les règles détaillées (longueur, chiffre…) sont dans app/models/credentials.py.
Password = Annotated[str, StringConstraints(min_length=1, max_length=PASSWORD_MAX_LENGTH)]
Token = Annotated[str, StringConstraints(min_length=1, max_length=200)]


# ── Reçu ──


class LoginInput(View):
    email: Email
    password: Password


class TokenInput(View):
    token: Token


class ActivationInput(View):
    token: Token
    first_name: Name
    last_name: Name
    password: Password


class ForgotPasswordInput(View):
    email: Email


class ResetPasswordInput(View):
    token: Token
    password: Password


class ChangePasswordInput(View):
    current_password: Password
    new_password: Password


# ── Renvoyé ──


class OrganisationSummary(View):
    id: int
    name: str
    code: str
    status: OrganisationStatus
    onboarding_completed: bool


class MandateSummary(View):
    id: int
    name: str


class CommissionSummary(View):
    id: int
    name: str


class AccountView(View):
    """Le compte connecté (type `User` du frontend)."""

    id: int
    first_name: str
    last_name: str
    email: str
    status: AccountStatus
    roles: list[Role]
    organisation: OrganisationSummary | None
    mandate: MandateSummary | None
    commissions: list[CommissionSummary]

    @classmethod
    def of(cls, user: User, access: Access) -> "AccountView":
        organisation = None
        if user.organisation:
            organisation = OrganisationSummary(
                id=user.organisation.id,
                name=user.organisation.name,
                code=user.organisation.code,
                status=user.organisation.status,
                onboarding_completed=user.organisation.onboarding_completed_at is not None,
            )
        return cls(
            id=user.id,
            first_name=user.first_name or "",
            last_name=user.last_name or "",
            email=user.email,
            status=user.status,
            roles=access.roles,
            organisation=organisation,
            mandate=MandateSummary.model_validate(access.mandate) if access.mandate else None,
            commissions=[CommissionSummary.model_validate(c) for c in access.commissions],
        )


class InvitationView(View):
    """Ce que la page d'activation affiche avant la saisie."""

    email: str
    organisation: str | None
