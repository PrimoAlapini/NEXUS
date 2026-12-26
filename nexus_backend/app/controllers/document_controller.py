"""Documents de l'auteur : création, questionnaire, brouillon, validation du texte."""

from typing import Annotated

from fastapi import APIRouter, Path, Query, Request, Response
from sqlalchemy import select

from app.core.auth import Current, CurrentAccount, DbSession, client_ip
from app.models.document import Document
from app.models.documents import (
    NewDocument,
    active_template_summaries,
    create_document,
    current_version,
    delete_document,
    find_document,
    is_signed,
    list_documents,
    projects_of,
    questions_of,
    reopen_draft,
    save_answers,
    save_sections,
    template_of,
    validate_draft,
    write_draft,
)
from app.models.enums import DocumentStatus, DocumentType
from app.models.journal import log_action
from app.models.mandate import Commission, Mandate
from app.models.template import DocumentTemplate
from app.views.documents import (
    AnswersInput,
    DocumentDetail,
    DocumentInput,
    DocumentSummary,
    ProjectRef,
    SectionsInput,
    TemplateSummary,
)

router = APIRouter(prefix="/documents", tags=["documents"])

DocumentId = Annotated[int, Path(ge=1, le=2**63 - 1)]


def _detail(db: DbSession, document: Document) -> DocumentDetail:
    db.refresh(document)
    version = current_version(document)
    template_ids = {item.template_id for item in document.versions}
    templates = {t.id: t for t in db.scalars(select(DocumentTemplate).where(DocumentTemplate.id.in_(template_ids)))}
    mandate = db.get(Mandate, document.mandate_id)
    assert mandate is not None
    return DocumentDetail.of(
        document,
        version=version,
        template=template_of(db, version),
        questions=questions_of(db, version),
        templates=templates,
        mandate=mandate,
        commission=db.get(Commission, document.commission_id) if document.commission_id else None,
        project=db.get(Document, document.project_id) if document.project_id else None,
        can_delete=document.status in (DocumentStatus.DRAFT, DocumentStatus.READY)
        and not is_signed(db, document),
    )


def _log(db: DbSession, request: Request, current: CurrentAccount, action: str, document: Document) -> None:
    log_action(
        db,
        action,
        actor=current.user,
        ip_address=client_ip(request),
        target=document,
        data={"type": document.document_type.value, "version": document.current_version},
    )


@router.get("")
def index(
    current: Current,
    db: DbSession,
    type: DocumentType | None = None,
    search: Annotated[str, Query(max_length=100)] = "",
) -> list[DocumentSummary]:
    """Les documents du compte connecté, le plus récemment modifié en premier."""
    current.organisation_id  # le Super Admin n'a pas de documents : 403
    return [DocumentSummary.of(d) for d in list_documents(db, current.user, document_type=type, search=search)]


@router.get("/projects")
def projects(current: Current, db: DbSession) -> list[ProjectRef]:
    """Documents de projet du compte, à choisir pour un rapport de projet."""
    current.organisation_id
    return [ProjectRef(id=d.id, title=d.title) for d in projects_of(db, current.user)]


@router.get("/templates")
def templates(current: Current, db: DbSession) -> list[TemplateSummary]:
    """Modèles actifs de l'organisation, un par type au plus."""
    return [TemplateSummary.model_validate(t) for t in active_template_summaries(db, current.organisation_id)]


@router.post("", status_code=201)
def create(data: DocumentInput, request: Request, current: Current, db: DbSession) -> DocumentDetail:
    current.organisation_id
    document = create_document(
        db,
        current.user,
        current.access,
        NewDocument(
            document_type=data.type,
            title=data.title,
            commission_id=data.commission_id,
            planned_date=data.planned_date,
            period_month=data.month(),
            project_id=data.project_id,
            period_label=data.period_label,
        ),
    )
    _log(db, request, current, "document.created", document)
    db.commit()
    return _detail(db, document)


@router.get("/{document_id}")
def show(document_id: DocumentId, current: Current, db: DbSession) -> DocumentDetail:
    return _detail(db, find_document(db, current.user, document_id))


@router.put("/{document_id}/answers")
def answers(document_id: DocumentId, data: AnswersInput, current: Current, db: DbSession) -> DocumentDetail:
    """Enregistre les réponses envoyées ; les autres restent telles quelles."""
    document = find_document(db, current.user, document_id)
    save_answers(db, document, [(answer.key, answer.value) for answer in data.answers])
    db.commit()
    return _detail(db, document)


@router.post("/{document_id}/draft")
def draft(document_id: DocumentId, current: Current, db: DbSession) -> DocumentDetail:
    """Rédige le texte à partir des réponses, sans toucher aux parties corrigées par l'auteur."""
    document = find_document(db, current.user, document_id)
    write_draft(db, document)
    db.commit()
    return _detail(db, document)


@router.put("/{document_id}/sections")
def sections(document_id: DocumentId, data: SectionsInput, current: Current, db: DbSession) -> DocumentDetail:
    document = find_document(db, current.user, document_id)
    save_sections(document, [(section.position, section.body) for section in data.sections])
    db.commit()
    return _detail(db, document)


@router.post("/{document_id}/validate")
def validate(document_id: DocumentId, request: Request, current: Current, db: DbSession) -> DocumentDetail:
    """Fige le texte : le document est prêt à signer."""
    document = find_document(db, current.user, document_id)
    validate_draft(document)
    _log(db, request, current, "document.draft_validated", document)
    db.commit()
    return _detail(db, document)


@router.post("/{document_id}/reopen")
def reopen(document_id: DocumentId, request: Request, current: Current, db: DbSession) -> DocumentDetail:
    """Revient au brouillon tant que la version n'est pas signée."""
    document = find_document(db, current.user, document_id)
    if reopen_draft(document):
        _log(db, request, current, "document.reopened", document)
        db.commit()
    return _detail(db, document)


@router.delete("/{document_id}", status_code=204)
def remove(document_id: DocumentId, request: Request, current: Current, db: DbSession) -> Response:
    document = find_document(db, current.user, document_id)
    _log(db, request, current, "document.deleted", document)
    delete_document(db, document)
    db.commit()
    return Response(status_code=204)
