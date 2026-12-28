"""Procuration et vérification publique (lot 7)."""

from datetime import date, datetime
from typing import Annotated

from pydantic import Field, StringConstraints, field_validator

from app.models.enums import DocumentType
from app.models.verification import Verified
from app.views.base import View, text


class ProxyInput(View):
    beneficiary_id: int = Field(ge=1, le=2**63 - 1)
    meeting: text(150)
    meeting_date: date
    place: text(150) | None = None
    scope: Annotated[str, StringConstraints(strip_whitespace=True, max_length=1000)] | None = None

    @field_validator("scope")
    @classmethod
    def _scope(cls, value: str | None) -> str | None:
        if value and "\x00" in value:
            raise ValueError("Ce texte contient un caractère non autorisé.")
        return value.replace("\r\n", "\n") if value else None


class VerificationView(View):
    """Ce que voit un visiteur : jamais le titre ni le texte du document."""

    code: str
    organisation: str
    document_type: DocumentType
    reference: str
    signer_name: str
    signer_role: str
    signed_at: datetime
    version: int
    # Empreinte SHA-256 du Word signé, à comparer à celle du fichier du visiteur.
    sha256: str
    replaced: bool
    latest_version: int

    @classmethod
    def of(cls, verified: Verified) -> "VerificationView":
        return cls.model_validate(verified)
