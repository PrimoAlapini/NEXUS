"""Décision du SG sur les versions signées, et archives de l'organisation (lot 6).

- File « À valider » : versions `submitted` du mandat actif, la plus ancienne signature en premier.
- Archiver, ou renvoyer en correction avec un motif obligatoire. Un SG peut décider sur son propre
  document (décision D8) : le journal le signale.
- Archives : toutes les versions `archived` de l'organisation, lisibles par chaque membre.
"""

from dataclasses import dataclass
from datetime import UTC, datetime

from sqlalchemy import and_, select
from sqlalchemy.orm import Session

from app.core.errors import ApiException
from app.models.document import Document, DocumentVersion, Review, Signature
from app.models.documents import current_version, document_not_found, touch
from app.models.enums import DocumentStatus, DocumentType, ReviewDecision
from app.models.signing import SIGNED_STATUSES
from app.models.user import User

REASON_LIMIT = 2000


@dataclass(frozen=True)
class SignedEntry:
    document: Document
    version: DocumentVersion
    signature: Signature
    review: Review | None
    author: User


def _entries(db: Session, statement) -> list[SignedEntry]:
    rows = db.execute(statement).all()
    authors = {
        user.id: user
        for user in db.scalars(select(User).where(User.id.in_({row[0].author_id for row in rows})))
    }
    return [
        SignedEntry(document, version, signature, review, authors[document.author_id])
        for document, version, signature, review in rows
    ]


def _signed_versions():
    return (
        select(Document, DocumentVersion, Signature, Review)
        .join(DocumentVersion, DocumentVersion.document_id == Document.id)
        .join(Signature, Signature.version_id == DocumentVersion.id)
        .outerjoin(Review, Review.version_id == DocumentVersion.id)
    )


def submissions(db: Session, organisation_id: int, mandate_id: int | None) -> list[SignedEntry]:
    """File « À valider » : la plus ancienne signature en premier."""
    if mandate_id is None:
        return []
    return _entries(
        db,
        _signed_versions()
        .where(
            Document.organisation_id == organisation_id,
            Document.mandate_id == mandate_id,
            DocumentVersion.status == DocumentStatus.SUBMITTED,
        )
        .order_by(Signature.signed_at, Document.id),
    )


def archives(
    db: Session, organisation_id: int, *, document_type: DocumentType | None = None, search: str = ""
) -> list[SignedEntry]:
    """Toutes les versions archivées de l'organisation, la plus récemment archivée en premier."""
    statement = _signed_versions().where(
        Document.organisation_id == organisation_id,
        DocumentVersion.status == DocumentStatus.ARCHIVED,
    )
    if document_type is not None:
        statement = statement.where(Document.document_type == document_type)
    for word in search.split():
        pattern = "%" + word.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_") + "%"
        statement = statement.where(Document.title.ilike(pattern, escape="\\"))
    return _entries(db, statement.order_by(Review.decided_at.desc(), Document.id.desc()))


def signed_entry(db: Session, document: Document, version: DocumentVersion) -> SignedEntry:
    row = db.execute(
        _signed_versions().where(and_(Document.id == document.id, DocumentVersion.id == version.id))
    ).one_or_none()
    if row is None:
        raise document_not_found()
    return _entries_from_row(db, row)


def _entries_from_row(db: Session, row) -> SignedEntry:
    document, version, signature, review = row
    author = db.get(User, document.author_id)
    assert author is not None
    return SignedEntry(document, version, signature, review, author)


def find_signed_document(db: Session, organisation_id: int, document_id: int) -> Document:
    """Document de l'organisation dont la version en cours est signée (pour le SG)."""
    document = db.get(Document, document_id)
    if (
        document is None
        or document.organisation_id != organisation_id
        or current_version(document).status not in SIGNED_STATUSES
    ):
        raise document_not_found()
    return document


def latest_archived(document: Document) -> DocumentVersion | None:
    archived = [v for v in document.versions if v.status is DocumentStatus.ARCHIVED]
    return archived[-1] if archived else None


def decide(
    db: Session, document: Document, reviewer: User, decision: ReviewDecision, reason: str | None
) -> Review:
    """Archive la version soumise, ou la renvoie à l'auteur avec un motif."""
    db.refresh(document, with_for_update=True)  # deux décisions ne peuvent pas se croiser
    version = current_version(document)
    if version.status is not DocumentStatus.SUBMITTED:
        raise ApiException(409, "Une décision a déjà été prise sur cette version.", "already_reviewed")
    if decision is ReviewDecision.CORRECTION_REQUESTED and not reason:
        raise ApiException(
            422, [{"loc": ["body", "reason"], "msg": "Ce champ est obligatoire.", "type": "missing"}]
        )
    review = Review(
        version_id=version.id,
        reviewer_id=reviewer.id,
        decision=decision,
        reason=reason if decision is ReviewDecision.CORRECTION_REQUESTED else None,
        decided_at=datetime.now(UTC),
    )
    db.add(review)
    status = DocumentStatus.ARCHIVED if decision is ReviewDecision.ARCHIVED else DocumentStatus.TO_CORRECT
    version.status = status
    document.status = status
    touch(document)
    db.flush()
    return review
