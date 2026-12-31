"""File « À valider » et décisions du SG ; archives de l'organisation, lisibles par chaque membre."""

from typing import Annotated

from fastapi import APIRouter, BackgroundTasks, Depends, Path, Query, Request

from app.core.auth import Current, CurrentAccount, DbSession, client_ip, require_roles
from app.core.mail import send_decision_mail
from app.models.access import Role
from app.models.document import Document, DocumentVersion
from app.models.documents import current_version, document_not_found
from app.models.enums import AccountStatus, DocumentStatus, DocumentType, ReviewDecision
from app.models.journal import log_action
from app.models.mandate import Commission, Mandate
from app.models.reviews import (
    SignedEntry,
    archives,
    decide,
    find_signed_document,
    latest_archived,
    signed_entry,
    submissions,
)
from app.models.documents import section_contents
from app.models.signing import can_read
from app.models.user import User
from app.views.reviews import CorrectionInput, SignedDocument, SignedSummary

router = APIRouter(tags=["validation et archives"])

Secretariat = Annotated[CurrentAccount, Depends(require_roles(Role.ORG_ADMIN))]
DocumentId = Annotated[int, Path(ge=1, le=2**63 - 1)]


def _signed_view(db: DbSession, current: CurrentAccount, entry: SignedEntry) -> SignedDocument:
    document = entry.document
    mandate = db.get(Mandate, document.mandate_id)
    assert mandate is not None
    is_author = document.author_id == current.user.id
    is_org_admin = Role.ORG_ADMIN in current.access.roles
    return SignedDocument.of(
        entry,
        sections=section_contents(db, entry.version),
        mandate=mandate,
        commission=db.get(Commission, document.commission_id) if document.commission_id else None,
        project=db.get(Document, document.project_id) if document.project_id else None,
        # L'historique ne montre que les versions signées que ce compte peut lire.
        readable=[
            version
            for version in document.versions
            if can_read(version, is_author=is_author, is_org_admin=is_org_admin)
        ],
    )


# ── File « À valider » (SG) ──


@router.get("/submissions")
def queue(current: Secretariat, db: DbSession) -> list[SignedSummary]:
    """Versions signées du mandat actif en attente de décision, la plus ancienne en premier."""
    mandate = current.access.mandate
    return [
        SignedSummary.of(entry)
        for entry in submissions(db, current.organisation_id, mandate.id if mandate else None)
    ]


@router.get("/submissions/{document_id}")
def show_submission(document_id: DocumentId, current: Secretariat, db: DbSession) -> SignedDocument:
    """Version en cours d'un document signé : à examiner, ou déjà décidée."""
    document = find_signed_document(db, current.organisation_id, document_id)
    return _signed_view(db, current, signed_entry(db, document, current_version(document)))


def _decide(
    db: DbSession,
    request: Request,
    tasks: BackgroundTasks,
    current: CurrentAccount,
    document_id: int,
    decision: ReviewDecision,
    reason: str | None,
) -> SignedDocument:
    document = find_signed_document(db, current.organisation_id, document_id)
    review = decide(db, document, current.user, decision, reason)
    own = document.author_id == current.user.id
    log_action(
        db,
        "document.archived" if decision is ReviewDecision.ARCHIVED else "document.correction_requested",
        actor=current.user,
        ip_address=client_ip(request),
        target=document,
        data={
            "type": document.document_type.value,
            "version": document.current_version,
            # D8 : un SG peut décider sur son propre document ; le journal le dit.
            **({"own_document": True} if own else {}),
        },
    )
    db.commit()
    author = db.get(User, document.author_id)
    if author and not own and author.status is AccountStatus.ACTIVE and author.deleted_at is None:
        tasks.add_task(
            send_decision_mail,
            author.email,
            document.title,
            document.current_version,
            document.id,
            decision is ReviewDecision.ARCHIVED,
            review.reason,
        )
    return _signed_view(db, current, signed_entry(db, document, current_version(document)))


@router.post("/submissions/{document_id}/archive")
def archive(
    document_id: DocumentId, request: Request, tasks: BackgroundTasks, current: Secretariat, db: DbSession
) -> SignedDocument:
    """Valide et archive la version soumise."""
    return _decide(db, request, tasks, current, document_id, ReviewDecision.ARCHIVED, None)


@router.post("/submissions/{document_id}/correction")
def request_correction(
    document_id: DocumentId,
    data: CorrectionInput,
    request: Request,
    tasks: BackgroundTasks,
    current: Secretariat,
    db: DbSession,
) -> SignedDocument:
    """Renvoie la version à son auteur, avec un motif obligatoire."""
    return _decide(db, request, tasks, current, document_id, ReviewDecision.CORRECTION_REQUESTED, data.reason)


# ── Archives (tout membre) ──


@router.get("/archives")
def archive_index(
    current: Current,
    db: DbSession,
    type: DocumentType | None = None,
    search: Annotated[str, Query(max_length=100)] = "",
) -> list[SignedSummary]:
    """Toutes les versions archivées de l'organisation, la plus récente en premier."""
    return [
        SignedSummary.of(entry)
        for entry in archives(db, current.organisation_id, document_type=type, search=search)
    ]


@router.get("/archives/{document_id}")
def archive_show(
    document_id: DocumentId,
    current: Current,
    db: DbSession,
    version: Annotated[int | None, Query(ge=1, le=10_000)] = None,
) -> SignedDocument:
    """Une version archivée ; sans `version`, la dernière archivée du document."""
    document = db.get(Document, document_id)
    if document is None or document.organisation_id != current.organisation_id:
        raise document_not_found()
    item: DocumentVersion | None
    if version is None:
        item = latest_archived(document)
    else:
        item = next((v for v in document.versions if v.version == version), None)
    if item is None or item.status is not DocumentStatus.ARCHIVED:
        raise document_not_found()
    return _signed_view(db, current, signed_entry(db, document, item))
