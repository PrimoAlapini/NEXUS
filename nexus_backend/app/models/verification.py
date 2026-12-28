"""Vérification publique d'un code (lot 7) : sans connexion, jamais le contenu du document.

Elle dit seulement si le code correspond à une version signée dans NEXUS, avec son signataire, sa
référence, sa date et l'empreinte SHA-256 du Word. Le visiteur compare lui-même son fichier à cette
empreinte : le navigateur la calcule, le fichier n'est jamais envoyé. Le nombre d'appels par
adresse IP est limité, et chaque appel est inscrit au journal (`verification.checked`).
"""

import re
from dataclasses import dataclass
from datetime import datetime, timedelta

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.errors import ApiException
from app.models.document import Document, DocumentVersion, Signature
from app.models.enums import DocumentType
from app.models.journal import count_recent, log_action
from app.models.organisation import Organisation

ACTION = "verification.checked"
WINDOW = timedelta(minutes=15)
LIMIT = 30


@dataclass(frozen=True)
class Verified:
    code: str
    organisation: str
    document_type: DocumentType
    reference: str
    signer_name: str
    signer_role: str
    signed_at: datetime
    version: int
    sha256: str
    # Une version plus récente du même document a été signée depuis.
    replaced: bool
    latest_version: int


def normalise(raw: str) -> str | None:
    """« abcd efgh », « ABCD-EFGH » → `ABCD-EFGH` ; None si ce n'est pas un code possible."""
    compact = re.sub(r"[\s\-]", "", raw).upper()
    if not re.fullmatch(r"[A-Z0-9]{8}", compact):
        return None
    return f"{compact[:4]}-{compact[4:]}"


def check_limit(db: Session, ip_address: str | None) -> None:
    if count_recent(db, ACTION, WINDOW, ip_address=ip_address) >= LIMIT:
        seconds = int(WINDOW.total_seconds())
        raise ApiException(
            429,
            f"Trop de vérifications. Réessayez dans {seconds // 60} minutes.",
            "too_many_attempts",
            {"Retry-After": str(seconds)},
        )


def verify(db: Session, raw_code: str, ip_address: str | None) -> Verified:
    """Le résultat d'un code reconnu ; sinon 404 `code_not_found`. L'appel compte dans la limite."""
    check_limit(db, ip_address)
    code = normalise(raw_code)
    row = (
        db.execute(
            select(Signature, DocumentVersion, Document)
            .join(DocumentVersion, DocumentVersion.id == Signature.version_id)
            .join(Document, Document.id == DocumentVersion.document_id)
            .where(Signature.verification_code == code)
        ).one_or_none()
        if code
        else None
    )
    # Rattaché au document trouvé : son organisation voit qui a vérifié ses documents, et quand.
    log_action(
        db,
        ACTION,
        ip_address=ip_address,
        target=row[2] if row else None,
        data={"code": code or raw_code[:20], "found": row is not None},
    )
    db.commit()
    if row is None:
        raise ApiException(
            404, "Ce code ne correspond à aucune version signée dans NEXUS.", "code_not_found"
        )

    signature, version, document = row
    organisation = db.get(Organisation, document.organisation_id)
    assert organisation is not None
    latest = db.scalar(
        select(func.max(DocumentVersion.version))
        .join(Signature, Signature.version_id == DocumentVersion.id)
        .where(DocumentVersion.document_id == document.id)
    )
    return Verified(
        code=signature.verification_code,
        organisation=organisation.name,
        document_type=document.document_type,
        reference=document.reference or "",
        signer_name=signature.signer_name,
        signer_role=signature.signer_role,
        signed_at=signature.signed_at,
        version=version.version,
        sha256=signature.file_sha256,
        replaced=latest > version.version,
        latest_version=latest,
    )
