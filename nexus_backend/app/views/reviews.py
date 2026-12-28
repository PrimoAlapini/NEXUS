"""File « À valider », examen par le SG et archives : versions signées vues par d'autres que l'auteur."""

from datetime import date, datetime
from typing import Annotated

from pydantic import StringConstraints, field_validator

from app.models.document import Document, DocumentVersion
from app.models.enums import DocumentStatus, DocumentType
from app.models.mandate import Commission, Mandate
from app.models.reviews import SignedEntry
from app.models.signing import full_name
from app.views.base import View
from app.views.documents import NamedRef, ProjectRef, ReviewView, SignatureView, month_of


class AuthorRef(View):
    id: int
    name: str


class SignedSummary(View):
    """Ligne de la file « À valider » ou des archives : une version signée."""

    id: int
    type: DocumentType
    title: str
    version: int
    status: DocumentStatus
    reference: str
    author: AuthorRef
    signed_at: datetime
    # Date de la décision (archives) ; null tant que la version attend le SG.
    decided_at: datetime | None
    # Dernière date utile, pour les tableaux : décision, sinon signature.
    updated_at: datetime
    message: str | None

    @classmethod
    def of(cls, entry: SignedEntry) -> "SignedSummary":
        decided_at = entry.review.decided_at if entry.review else None
        return cls(
            id=entry.document.id,
            type=entry.document.document_type,
            title=entry.document.title,
            version=entry.version.version,
            status=entry.version.status,
            reference=entry.document.reference or "",
            author=AuthorRef(id=entry.author.id, name=full_name(entry.author)),
            signed_at=entry.signature.signed_at,
            decided_at=decided_at,
            updated_at=decided_at or entry.signature.signed_at,
            message=entry.signature.message,
        )


class SignedSection(View):
    position: int
    title: str
    body: str


class SignedVersionRef(View):
    """Une version signée du même document, que ce compte peut lire et télécharger."""

    version: int
    status: DocumentStatus
    signed_at: datetime
    verification_code: str


class SignedDocument(View):
    """Une version signée, en lecture seule (examen du SG, archives)."""

    id: int
    type: DocumentType
    title: str
    version: int
    status: DocumentStatus
    reference: str
    author: AuthorRef
    mandate: NamedRef
    commission: NamedRef | None
    project: ProjectRef | None
    planned_date: date | None
    period_month: str | None
    period_label: str | None
    sections: list[SignedSection]
    signature: SignatureView
    review: ReviewView | None
    versions: list[SignedVersionRef]

    @classmethod
    def of(
        cls,
        entry: SignedEntry,
        *,
        mandate: Mandate,
        commission: Commission | None,
        project: Document | None,
        readable: list[DocumentVersion],
    ) -> "SignedDocument":
        document, version = entry.document, entry.version
        return cls(
            id=document.id,
            type=document.document_type,
            title=document.title,
            version=version.version,
            status=version.status,
            reference=document.reference or "",
            author=AuthorRef(id=entry.author.id, name=full_name(entry.author)),
            mandate=NamedRef(id=mandate.id, name=mandate.name),
            commission=NamedRef(id=commission.id, name=commission.name) if commission else None,
            project=ProjectRef(id=project.id, title=project.title) if project else None,
            planned_date=document.planned_date,
            period_month=month_of(document.period_month),
            period_label=document.period_label,
            sections=[
                SignedSection(position=s.position, title=s.title, body=s.body) for s in version.sections
            ],
            signature=SignatureView.of(entry.signature, document.reference or ""),
            review=ReviewView.of(entry.review),
            versions=[
                SignedVersionRef(
                    version=item.version,
                    status=item.status,
                    signed_at=item.signature.signed_at,
                    verification_code=item.signature.verification_code,
                )
                for item in readable
                if item.signature is not None
            ],
        )


class CorrectionInput(View):
    """Renvoi en correction : le motif est obligatoire, il est montré à l'auteur."""

    reason: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=2000)]

    @field_validator("reason")
    @classmethod
    def _reason(cls, value: str) -> str:
        if "\x00" in value:
            raise ValueError("Ce texte contient un caractère non autorisé.")
        return value.replace("\r\n", "\n")
