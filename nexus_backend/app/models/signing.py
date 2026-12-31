"""Signature d'une version, version suivante et droits de lecture des versions signées (lot 6).

Cycle : `ready` → signature → `submitted` → décision du SG (`app/models/reviews.py`) →
`archived` ou `to_correct`. Depuis `to_correct` ou `archived`, l'auteur crée la version suivante
(décision D7), qui repart en `draft` avec les réponses et le texte de la précédente.
"""

import secrets
from dataclasses import dataclass
from datetime import UTC, datetime

from sqlalchemy import exists, select
from sqlalchemy.orm import Session

from app.core import storage
from app.core.errors import ApiException
from app.models.access import Access, Role
from app.models.document import Document, DocumentAnswer, DocumentSection, DocumentVersion, Signature
from app.models.documents import (
    MONTHS,
    PROJECT_LEAD_LABEL,
    current_version,
    document_not_found,
    section_contents,
    template_of,
    touch,
)
from app.models.enums import DocumentStatus, DocumentType
from app.models.file import StoredFile
from app.models.mandate import Commission, Mandate
from app.models.organisation import Organisation
from app.models.reference import build_reference, next_reference_number
from app.models.templates import DOCX_MIME
from app.models.user import User
from app.models.word import Section, SignaturePart, WordContent, WordError, png_size, render

# Tracé : une image PNG raisonnable (le frontend envoie le canevas, quelques dizaines de Ko).
SIGNATURE_IMAGE_LIMIT = 300 * 1024
SIGNATURE_MAX_SIDE = 4000
# Sans 0, O, 1 ni I : le code se recopie sans confusion.
CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"

SIGNED_STATUSES = (DocumentStatus.SUBMITTED, DocumentStatus.TO_CORRECT, DocumentStatus.ARCHIVED)


def full_name(user: User) -> str:
    return " ".join(part for part in (user.first_name, user.last_name) if part) or user.email


def date_label(moment: datetime) -> str:
    return f"{moment.day} {MONTHS[moment.month - 1]} {moment.year}"


def new_verification_code(db: Session) -> str:
    """`XXXX-XXXX`, unique parmi toutes les signatures."""
    while True:
        raw = "".join(secrets.choice(CODE_ALPHABET) for _ in range(8))
        code = f"{raw[:4]}-{raw[4:]}"
        if not db.scalar(select(exists().where(Signature.verification_code == code))):
            return code


def check_signature_image(image: bytes) -> None:
    if len(image) > SIGNATURE_IMAGE_LIMIT:
        raise ApiException(422, [_image_issue("Le tracé est trop volumineux.")])
    size = png_size(image)
    if size is None:
        raise ApiException(422, [_image_issue("Le tracé doit être une image PNG.")])
    if max(size) > SIGNATURE_MAX_SIDE:
        raise ApiException(422, [_image_issue("Le tracé est trop grand.")])


def _image_issue(message: str) -> dict:
    return {"loc": ["body", "image"], "msg": message, "type": "business_rule"}


def _lock(db: Session, document: Document) -> DocumentVersion:
    """Verrouille le document jusqu'à la fin de la transaction : deux signatures, deux décisions
    ou une signature et une nouvelle version ne peuvent pas se croiser."""
    db.refresh(document, with_for_update=True)
    return current_version(document)


def signer_role(db: Session, document: Document, organisation: Organisation, access: Access) -> str:
    """Fonction du signataire pour ce document, vérifiée au moment de signer."""
    if document.document_type is DocumentType.RMC:
        commission = next((c for c in access.commissions if c.id == document.commission_id), None)
        if commission is None:
            raise ApiException(
                403,
                f"Vous n'êtes plus {organisation.commission_head_label.lower()} de cette commission : "
                "vous ne pouvez pas signer ce rapport.",
                "forbidden",
            )
        return f"{organisation.commission_head_label} · {commission.name}"[:150]
    if Role.PROJECT_LEAD not in access.roles:
        raise ApiException(
            403, "Vous n'êtes plus Directeur de projet : vous ne pouvez pas signer ce document.", "forbidden"
        )
    return PROJECT_LEAD_LABEL


@dataclass
class SignedResult:
    signature: Signature
    # Fichiers déposés : à retirer si la transaction échoue ensuite.
    saved: list[storage.SavedFile]


def sign_document(
    db: Session,
    document: Document,
    *,
    signer: User,
    access: Access,
    image: bytes,
    message: str | None,
    ip_address: str | None,
) -> SignedResult:
    """Signe la version prête : référence, code, Word généré, fichiers protégés, puis `submitted`.

    Tout se fait dans la transaction de l'appelant. Si une étape échoue, rien n'est enregistré :
    le numéro de référence est rendu, et les fichiers déjà déposés sont retirés.
    """
    version = _lock(db, document)
    if version.status is DocumentStatus.DRAFT:
        raise ApiException(409, "Validez d'abord le texte du document.", "document_not_ready")
    if version.status is not DocumentStatus.READY:
        raise ApiException(409, "Cette version est déjà signée.", "document_locked")
    check_signature_image(image)

    organisation = db.get(Organisation, document.organisation_id)
    mandate = db.get(Mandate, document.mandate_id)
    assert organisation is not None and mandate is not None
    role = signer_role(db, document, organisation, access)
    commission = db.get(Commission, document.commission_id) if document.commission_id else None

    template_file = db.get(StoredFile, template_of(db, version).file_id)
    assert template_file is not None
    template = storage.read(
        provider_name=template_file.provider,
        public_id=template_file.public_id,
        resource_type=template_file.resource_type,
        delivery_type=template_file.delivery_type,
        mime_type=template_file.mime_type,
    )

    now = datetime.now(UTC)
    if document.reference is None:  # attribuée à la première signature, gardée ensuite
        number = next_reference_number(db, mandate.id, document.document_type, now.year)
        document.reference = build_reference(
            organisation.code, document.document_type, mandate.name, now.year, number
        )
    code = new_verification_code(db)
    name = full_name(signer)
    try:
        word = render(
            template,
            WordContent(
                title=document.title,
                organisation=organisation.name,
                mandate=mandate.name,
                commission=commission.name if commission else "",
                version=version.version,
                sections=[
                    Section(c.title, c.body, style=c.style, block=c.block, tables=c.tables)
                    for c in section_contents(db, version)
                ],
                signature=SignaturePart(
                    reference=document.reference,
                    code=code,
                    date=date_label(now),
                    signer=name,
                    role=role,
                    image=image,
                ),
            ),
        )
    except WordError as error:
        raise ApiException(
            409, f"{error} Prévenez le secrétariat (gabarit Word).", "template_invalid"
        ) from error

    saved: list[storage.SavedFile] = []
    try:
        saved.append(
            storage.save(image, organisation_id=organisation.id, extension=".png", resource_type="image", private=True)
        )
        saved.append(
            storage.save(word, organisation_id=organisation.id, extension=".docx", resource_type="raw", private=True)
        )
        image_file = _stored(saved[0], organisation.id, signer.id, "signature.png", "image/png", len(image))
        word_file = _stored(
            saved[1], organisation.id, signer.id, f"{document.reference}-v{version.version}.docx", DOCX_MIME, len(word)
        )
        db.add_all([image_file, word_file])
        db.flush()
        signature = Signature(
            version_id=version.id,
            signer_id=signer.id,
            signer_name=name[:200],
            signer_role=role,
            signature_image_file_id=image_file.id,
            message=message,
            verification_code=code,
            document_file_id=word_file.id,
            file_sha256=saved[1].sha256,
            signed_at=now,
            ip_address=ip_address,
        )
        db.add(signature)
        version.status = DocumentStatus.SUBMITTED
        document.status = DocumentStatus.SUBMITTED
        touch(document)
        db.flush()
    except BaseException:
        for item in saved:
            storage.discard(item)
        raise
    return SignedResult(signature, saved)


def _stored(
    saved: storage.SavedFile, organisation_id: int, user_id: int, filename: str, mime: str, size: int
) -> StoredFile:
    return StoredFile(
        organisation_id=organisation_id,
        uploaded_by_id=user_id,
        provider=saved.provider,
        public_id=saved.public_id,
        resource_type=saved.resource_type,
        delivery_type=saved.delivery_type,
        secure_url=saved.secure_url,
        original_filename=filename[:255],
        mime_type=mime,
        size_bytes=size,
        sha256=saved.sha256,
    )


def create_next_version(db: Session, document: Document) -> DocumentVersion:
    """Version suivante (D7) : depuis `to_correct` ou `archived`, jamais depuis `submitted`.

    Elle garde le modèle, le gabarit, les réponses et le texte de la précédente : l'auteur corrige ce qui
    doit l'être, puis valide et signe de nouveau. La référence du document ne change pas.
    """
    previous = _lock(db, document)
    if previous.status is DocumentStatus.SUBMITTED:
        raise ApiException(
            409, "Cette version attend la décision du secrétariat.", "document_submitted"
        )
    if previous.status not in (DocumentStatus.TO_CORRECT, DocumentStatus.ARCHIVED):
        raise ApiException(409, "Cette version n'est pas encore signée : modifiez-la directement.", "document_not_signed")
    version = DocumentVersion(
        version=previous.version + 1,
        template_id=previous.template_id,
        model_id=previous.model_id,
        status=DocumentStatus.DRAFT,
        answers=[DocumentAnswer(question_code=a.question_code, value=a.value) for a in previous.answers],
        sections=[
            DocumentSection(
                position=s.position, code=s.code, title=s.title, body=s.body, generated_body=s.generated_body
            )
            for s in previous.sections
        ],
    )
    document.versions.append(version)
    document.current_version = version.version
    document.status = DocumentStatus.DRAFT
    touch(document)
    db.flush()
    return version


# ── Lecture des versions signées ──


def can_read(version: DocumentVersion, *, is_author: bool, is_org_admin: bool) -> bool:
    """L'auteur lit toutes ses versions ; le SG, les versions signées ; tout membre, les archives."""
    if is_author:
        return True
    if is_org_admin:
        return version.status in SIGNED_STATUSES
    return version.status is DocumentStatus.ARCHIVED


def readable_version(
    db: Session, user: User, access: Access, document_id: int, number: int
) -> tuple[Document, DocumentVersion]:
    """Une version que ce compte a le droit de lire, sinon « introuvable »."""
    document = db.get(Document, document_id)
    if document is None or document.organisation_id != user.organisation_id:
        raise document_not_found()
    version = next((v for v in document.versions if v.version == number), None)
    if version is None or not can_read(
        version, is_author=document.author_id == user.id, is_org_admin=Role.ORG_ADMIN in access.roles
    ):
        raise document_not_found()
    return document, version


def signed_file(db: Session, version: DocumentVersion, *, image: bool) -> tuple[StoredFile, bytes]:
    """Word signé (ou tracé) d'une version, lu dans le stockage."""
    if version.signature is None:
        raise ApiException(404, "Cette version n'est pas signée.", "file_not_found")
    file = db.get(
        StoredFile,
        version.signature.signature_image_file_id if image else version.signature.document_file_id,
    )
    assert file is not None
    content = storage.read(
        provider_name=file.provider,
        public_id=file.public_id,
        resource_type=file.resource_type,
        delivery_type=file.delivery_type,
        mime_type=file.mime_type,
    )
    return file, content
