"""Modèles Word de l'organisation : un modèle actif par type, versionné."""

from typing import Annotated

from fastapi import APIRouter, Depends, Path, Request
from sqlalchemy.exc import IntegrityError

from app.core import storage
from app.core.auth import CurrentAccount, DbSession, client_ip, require_roles
from app.core.errors import ApiException, RuleError
from app.core.uploads import ReceivedFile, file_body
from app.models.access import Role
from app.models.enums import DocumentType
from app.models.file import StoredFile
from app.models.journal import log_action
from app.models.templates import (
    DOCX_MIME,
    active_templates,
    create_version,
    docx_problem,
    find_template,
    find_template_file,
)
from app.views.configuration import TemplateInput, TemplateSlot, TemplateView, UploadedFileView

router = APIRouter(prefix="/templates", tags=["modèles"])

Secretariat = Annotated[CurrentAccount, Depends(require_roles(Role.ORG_ADMIN))]
DOCX_LIMIT = 10 * 1024 * 1024


def _view(db: DbSession, template) -> TemplateView:
    return TemplateView.of(template, db.get(StoredFile, template.file_id))


@router.get("")
def index(current: Secretariat, db: DbSession) -> list[TemplateSlot]:
    """Les quatre types de document, chacun avec son modèle actif ou null."""
    active = active_templates(db, current.organisation_id)
    return [
        TemplateSlot(
            document_type=document_type,
            active=_view(db, active[document_type]) if document_type in active else None,
        )
        for document_type in DocumentType
    ]


@router.get("/{template_id}")
def show(
    template_id: Annotated[int, Path(ge=1, le=2**63 - 1)], current: Secretariat, db: DbSession
) -> TemplateView:
    template = find_template(db, current.organisation_id, template_id)
    if template is None:
        raise ApiException(404, "Ce modèle n'existe pas.", "template_not_found")
    return _view(db, template)


@router.post("/files", status_code=201)
def upload_file(
    # Les droits d'abord : le fichier n'est lu qu'ensuite.
    current: Secretariat,
    upload: Annotated[ReceivedFile, Depends(file_body(DOCX_LIMIT))],
    db: DbSession,
) -> UploadedFileView:
    """Dépose un fichier Word (envoyé tel quel dans le corps) après avoir vérifié `{{corps}}`.
    Le fichier ne sert qu'une fois attaché à une version (`POST /templates`)."""
    if problem := docx_problem(upload.content):
        raise ApiException(422, problem, "template_invalid")
    saved = storage.save(
        upload.content,
        organisation_id=current.organisation_id,
        extension=".docx",
        resource_type="raw",
        private=True,
    )
    file = StoredFile(
        organisation_id=current.organisation_id,
        uploaded_by_id=current.user.id,
        provider=saved.provider,
        public_id=saved.public_id,
        resource_type=saved.resource_type,
        delivery_type=saved.delivery_type,
        secure_url=saved.secure_url,
        original_filename=upload.filename,
        mime_type=DOCX_MIME,
        size_bytes=len(upload.content),
        sha256=saved.sha256,
    )
    db.add(file)
    db.commit()
    return UploadedFileView(file_id=file.id, file_name=file.original_filename or "")


@router.post("", status_code=201)
def create(data: TemplateInput, request: Request, current: Secretariat, db: DbSession) -> TemplateView:
    """Nouvelle version active du modèle d'un type. Les documents déjà créés n'en changent pas."""
    file = None
    if data.file_id is not None:
        file = find_template_file(db, current.organisation_id, data.file_id)
        if file is None:
            raise RuleError("Ce fichier est introuvable. Importez-le de nouveau.", "fileId")
    try:
        template = create_version(
            db,
            organisation_id=current.organisation_id,
            document_type=data.document_type,
            title=data.title,
            file=file,
            questions=[q.data() for q in data.questions] if data.questions is not None else None,
            created_by_id=current.user.id,
        )
    except IntegrityError:
        db.rollback()
        raise ApiException(
            409, "Une autre version vient d'être enregistrée. Rechargez la page.", "template_conflict"
        ) from None
    log_action(
        db,
        "template.version_created",
        actor=current.user,
        ip_address=client_ip(request),
        data={"template_id": template.id, "type": template.document_type.value, "version": template.version},
    )
    db.commit()
    return _view(db, template)
