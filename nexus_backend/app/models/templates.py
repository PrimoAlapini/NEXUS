"""Gabarits : le Word de sortie de chaque organisation, contrôle du fichier et versions.

Le questionnaire et les rubriques viennent du modèle général (`app/models/general_models.py`).
"""

import io
import re
import zipfile

from sqlalchemy import func, select, update
from sqlalchemy.orm import Session

from app.core.errors import RuleError
from app.models.enums import DocumentType
from app.models.file import StoredFile
from app.models.template import DocumentTemplate

DOCX_MIME = "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
BODY_TAG = "{{corps}}"
# Taille maximale du texte décompressé lu dans le Word (protection contre les archives piégées).
_MAX_XML = 30 * 1024 * 1024


def docx_problem(content: bytes) -> str | None:
    """Pourquoi ce fichier n'est pas un modèle utilisable, ou None."""
    not_word = "Ce fichier n'est pas un document Word (.docx)."
    try:
        archive = zipfile.ZipFile(io.BytesIO(content))
        with archive.open("word/document.xml") as stream:
            xml = stream.read(_MAX_XML + 1)
    except (zipfile.BadZipFile, KeyError, RuntimeError, NotImplementedError, OSError, EOFError):
        return not_word
    if len(xml) > _MAX_XML:
        return "Ce document Word est trop volumineux."
    # Word découpe souvent un mot en plusieurs morceaux : on lit le texte sans les balises XML.
    text = re.sub(r"<[^>]*>", "", xml.decode("utf-8", errors="replace"))
    if BODY_TAG not in text:
        return f"La balise {BODY_TAG} est introuvable dans ce document."
    return None


def active_templates(db: Session, organisation_id: int) -> dict[DocumentType, DocumentTemplate]:
    templates = db.scalars(
        select(DocumentTemplate).where(
            DocumentTemplate.organisation_id == organisation_id, DocumentTemplate.is_active
        )
    )
    return {template.document_type: template for template in templates}


def find_template(db: Session, organisation_id: int, template_id: int) -> DocumentTemplate | None:
    return db.scalars(
        select(DocumentTemplate).where(
            DocumentTemplate.id == template_id, DocumentTemplate.organisation_id == organisation_id
        )
    ).one_or_none()


def find_template_file(db: Session, organisation_id: int, file_id: int) -> StoredFile | None:
    """Fichier Word déposé par cette organisation."""
    return db.scalars(
        select(StoredFile).where(
            StoredFile.id == file_id,
            StoredFile.organisation_id == organisation_id,
            StoredFile.mime_type == DOCX_MIME,
        )
    ).one_or_none()


def create_version(
    db: Session,
    *,
    organisation_id: int,
    document_type: DocumentType,
    title: str,
    file: StoredFile | None,
    created_by_id: int,
) -> DocumentTemplate:
    """Nouvelle version active du gabarit d'un type. Sans fichier : celui de la version active
    (changement de titre seul). Les documents déjà créés gardent la version qu'ils utilisaient."""
    current = active_templates(db, organisation_id).get(document_type)
    if file is None:
        if current is None:
            raise RuleError("Choisissez le fichier Word du gabarit.", "fileId")
        file_id = current.file_id
    else:
        file_id = file.id

    version = (
        db.scalar(
            select(func.max(DocumentTemplate.version)).where(
                DocumentTemplate.organisation_id == organisation_id,
                DocumentTemplate.document_type == document_type,
            )
        )
        or 0
    ) + 1
    db.execute(
        update(DocumentTemplate)
        .where(
            DocumentTemplate.organisation_id == organisation_id,
            DocumentTemplate.document_type == document_type,
            DocumentTemplate.is_active,
        )
        .values(is_active=False)
    )
    db.flush()
    template = DocumentTemplate(
        organisation_id=organisation_id,
        document_type=document_type,
        version=version,
        title=title,
        file_id=file_id,
        is_active=True,
        created_by_id=created_by_id,
    )
    db.add(template)
    db.flush()
    return template
