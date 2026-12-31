"""Procuration et vérification publique (lots 7 et 8)."""

from datetime import date, datetime
from typing import Annotated

from pydantic import Field, StringConstraints, field_validator

from app.models.enums import DocumentType
from app.models.verification import Verified
from app.views.base import View
from app.views.documents import QuestionAnswer


class ProxyInput(View):
    """Valeurs des champs du modèle de procuration, par code (ex. `beneficiaire_nom`)."""

    values: dict[
        Annotated[str, StringConstraints(max_length=30)],
        Annotated[str, StringConstraints(max_length=12_000)] | None,
    ] = Field(max_length=60)


class ProxyModelView(View):
    """Le formulaire de la procuration : les champs du modèle publié et son texte fixe."""

    version: int
    fields: list[QuestionAnswer]
    fixed_text: str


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
