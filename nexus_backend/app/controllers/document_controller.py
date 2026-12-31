"""Documents de l'auteur : création, questionnaire, brouillon, validation, signature, versions.

Le Word signé et le tracé d'une version se lisent aussi par le SG (versions signées) et par
chaque membre (versions archivées) : voir `can_read` dans `app/models/signing.py`.
"""

from typing import Annotated

from fastapi import APIRouter, BackgroundTasks, Path, Query, Request, Response
from sqlalchemy import select

from app.core import storage
from app.core.auth import Current, CurrentAccount, DbSession, client_ip
from app.core.mail import send_submission_mail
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
    model_of,
    projects_of,
    reopen_draft,
    save_answers,
    save_sections,
    section_contents,
    template_of,
    validate_draft,
    write_draft,
)
from app.models.enums import AccountStatus, DocumentStatus, DocumentType
from app.models.general_model import GeneralModel
from app.models.general_models import active_model
from app.models.journal import log_action
from app.models.mandate import Commission, Mandate
from app.models.signing import create_next_version, full_name, readable_version, sign_document, signed_file
from app.models.template import DocumentTemplate
from app.models.templates import DOCX_MIME
from app.models.user import User
from app.views.documents import (
    AnswersInput,
    DocumentDetail,
    DocumentInput,
    DocumentSummary,
    ProjectRef,
    SectionsInput,
    SignInput,
    TemplateSummary,
)

router = APIRouter(prefix="/documents", tags=["documents"])

DocumentId = Annotated[int, Path(ge=1, le=2**63 - 1)]
VersionNumber = Annotated[int, Path(ge=1, le=10_000)]


def _detail(db: DbSession, document: Document) -> DocumentDetail:
    db.refresh(document)
    version = current_version(document)
    template_ids = {item.template_id for item in document.versions}
    templates = {t.id: t for t in db.scalars(select(DocumentTemplate).where(DocumentTemplate.id.in_(template_ids)))}
    model_ids = {item.model_id for item in document.versions}
    models = {m.id: m for m in db.scalars(select(GeneralModel).where(GeneralModel.id.in_(model_ids)))}
    mandate = db.get(Mandate, document.mandate_id)
    assert mandate is not None
    return DocumentDetail.of(
        document,
        version=version,
        template=template_of(db, version),
        model=model_of(db, version),
        sections=section_contents(db, version),
        templates=templates,
        models=models,
        mandate=mandate,
        commission=db.get(Commission, document.commission_id) if document.commission_id else None,
        project=db.get(Document, document.project_id) if document.project_id else None,
        can_delete=document.status in (DocumentStatus.DRAFT, DocumentStatus.READY)
        and not is_signed(db, document),
    )


def _log(
    db: DbSession, request: Request, current: CurrentAccount, action: str, document: Document, **data
) -> None:
    log_action(
        db,
        action,
        actor=current.user,
        ip_address=client_ip(request),
        target=document,
        data={"type": document.document_type.value, "version": document.current_version, **data},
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
    """Gabarits actifs de l'organisation, un par type au plus, avec la version du modèle général
    publié pour ce type (null : aucun modèle, le document ne peut pas être créé)."""
    summaries = []
    for template in active_template_summaries(db, current.organisation_id):
        model = active_model(db, template.document_type)
        summaries.append(
            TemplateSummary(
                document_type=template.document_type,
                version=template.version,
                title=template.title,
                model_version=model.version if model else None,
            )
        )
    return summaries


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
    save_answers(db, document, [(answer.code, answer.value) for answer in data.answers])
    db.commit()
    return _detail(db, document)


@router.post("/{document_id}/draft")
def draft(document_id: DocumentId, current: Current, db: DbSession) -> DocumentDetail:
    """Rédige le texte par IA à partir des réponses, sans toucher aux rubriques corrigées par
    l'auteur. Refusé (422) tant qu'une réponse obligatoire manque ; 503 si l'IA est indisponible."""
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


# ── Signature et versions (lot 6) ──


@router.post("/{document_id}/sign")
def sign(
    document_id: DocumentId,
    data: SignInput,
    request: Request,
    tasks: BackgroundTasks,
    current: Current,
    db: DbSession,
) -> DocumentDetail:
    """Signe la version prête et la transmet au secrétariat. Rien n'est enregistré en cas d'échec."""
    document = find_document(db, current.user, document_id)
    result = sign_document(
        db,
        document,
        signer=current.user,
        access=current.access,
        image=data.image_bytes(),
        message=data.message,
        ip_address=client_ip(request),
    )
    try:
        _log(
            db,
            request,
            current,
            "document.signed",
            document,
            reference=document.reference,
            code=result.signature.verification_code,
        )
        secretaries = db.scalars(
            select(User).where(
                User.organisation_id == document.organisation_id,
                User.is_org_admin,
                User.status == AccountStatus.ACTIVE,
                User.deleted_at.is_(None),
                User.id != current.user.id,
            )
        ).all()
        db.commit()
    except BaseException:
        db.rollback()
        for item in result.saved:
            storage.discard(item)
        raise
    for secretary in secretaries:
        tasks.add_task(
            send_submission_mail,
            secretary.email,
            full_name(current.user),
            document.title,
            document.current_version,
            document.id,
        )
    return _detail(db, document)


@router.post("/{document_id}/versions", status_code=201)
def next_version(document_id: DocumentId, request: Request, current: Current, db: DbSession) -> DocumentDetail:
    """Version suivante, depuis une version renvoyée en correction ou archivée (D7)."""
    document = find_document(db, current.user, document_id)
    create_next_version(db, document)
    _log(db, request, current, "document.version_created", document)
    db.commit()
    return _detail(db, document)


@router.get("/{document_id}/versions/{version}/file", response_model=None)
def download(document_id: DocumentId, version: VersionNumber, current: Current, db: DbSession) -> Response:
    """Le Word signé de cette version : auteur, SG, ou tout membre si elle est archivée."""
    document, item = readable_version(db, current.user, current.access, document_id, version)
    file, content = signed_file(db, item, image=False)
    name = file.original_filename or f"{document.reference}-v{item.version}.docx"
    return Response(
        content,
        media_type=DOCX_MIME,
        headers={
            "Content-Disposition": f'attachment; filename="{name}"',
            "Cache-Control": "private, no-store",
        },
    )


@router.get("/{document_id}/versions/{version}/signature", response_model=None)
def signature_image(
    document_id: DocumentId, version: VersionNumber, current: Current, db: DbSession
) -> Response:
    """Le tracé de la signature, affiché sous le texte signé. Il ne change jamais."""
    _, item = readable_version(db, current.user, current.access, document_id, version)
    _, content = signed_file(db, item, image=True)
    return Response(content, media_type="image/png", headers={"Cache-Control": "private, max-age=86400"})
