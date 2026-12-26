"""L'organisation du compte connecté : identité, logo, types de réunion, onboarding."""

from typing import Annotated

from fastapi import APIRouter, Depends, Request, Response
from fastapi.responses import RedirectResponse

from app.core import storage
from app.core.auth import Current, CurrentAccount, DbSession, client_ip, require_roles
from app.core.errors import ApiException
from app.core.uploads import ReceivedFile, file_body
from app.models.access import Role
from app.models.configuration import (
    complete_onboarding,
    list_meeting_types,
    onboarding_of,
    replace_meeting_types,
)
from app.models.file import StoredFile
from app.models.journal import log_action
from app.models.organisation import Organisation
from app.views.configuration import (
    IdentityInput,
    MeetingTypesInput,
    MeetingTypesView,
    OnboardingView,
    OrganisationView,
)

router = APIRouter(tags=["organisation"])

Secretariat = Annotated[CurrentAccount, Depends(require_roles(Role.ORG_ADMIN))]

LOGO_LIMIT = 512 * 1024
# Formats acceptés, reconnus à leurs premiers octets (le type annoncé par le navigateur ne suffit pas).
_LOGO_SIGNATURES = {
    "image/png": (b"\x89PNG\r\n\x1a\n", ".png"),
    "image/jpeg": (b"\xff\xd8\xff", ".jpg"),
}


def _logo_format(content: bytes) -> tuple[str, str] | None:
    for mime, (signature, extension) in _LOGO_SIGNATURES.items():
        if content.startswith(signature):
            return mime, extension
    if content[:4] == b"RIFF" and content[8:12] == b"WEBP":
        return "image/webp", ".webp"
    return None


def _organisation(db: DbSession, current: CurrentAccount) -> Organisation:
    organisation = db.get(Organisation, current.organisation_id)
    assert organisation is not None  # le compte est connecté : son organisation existe
    return organisation


@router.get("/organisation")
def show(current: Current, db: DbSession) -> OrganisationView:
    """Lisible par tous les membres."""
    return OrganisationView.of(_organisation(db, current))


@router.put("/organisation")
def update_identity(
    data: IdentityInput, request: Request, current: Secretariat, db: DbSession
) -> OrganisationView:
    organisation = _organisation(db, current)
    organisation.name = data.name
    organisation.currency = data.currency
    organisation.commission_label = data.commission_label
    organisation.commission_head_label = data.commission_head_label
    organisation.validator_label = data.validator_label
    log_action(db, "organisation.identity_updated", actor=current.user, ip_address=client_ip(request), target=organisation)
    db.commit()
    return OrganisationView.of(organisation)


# ── Logo ──


@router.put("/organisation/logo")
def upload_logo(
    # Les droits d'abord : le fichier n'est lu qu'ensuite.
    current: Secretariat,
    upload: Annotated[ReceivedFile, Depends(file_body(LOGO_LIMIT))],
    request: Request,
    db: DbSession,
) -> OrganisationView:
    """Le fichier est envoyé tel quel dans le corps : PNG, JPEG ou WebP, 512 Ko au plus."""
    found = _logo_format(upload.content)
    if found is None:
        raise ApiException(422, "Le logo doit être une image PNG, JPEG ou WebP.", "file_type")
    mime, extension = found
    organisation = _organisation(db, current)
    saved = storage.save(
        upload.content,
        organisation_id=organisation.id,
        extension=extension,
        resource_type="image",
        private=False,
    )
    file = StoredFile(
        organisation_id=organisation.id,
        uploaded_by_id=current.user.id,
        provider=saved.provider,
        public_id=saved.public_id,
        resource_type=saved.resource_type,
        delivery_type=saved.delivery_type,
        secure_url=saved.secure_url,
        original_filename=upload.filename,
        mime_type=mime,
        size_bytes=len(upload.content),
        sha256=saved.sha256,
    )
    db.add(file)
    db.flush()
    organisation.logo_file_id = file.id
    log_action(db, "organisation.logo_updated", actor=current.user, ip_address=client_ip(request), target=organisation)
    db.commit()
    return OrganisationView.of(organisation)


@router.delete("/organisation/logo")
def remove_logo(request: Request, current: Secretariat, db: DbSession) -> OrganisationView:
    organisation = _organisation(db, current)
    if organisation.logo_file_id is not None:
        organisation.logo_file_id = None
        log_action(db, "organisation.logo_removed", actor=current.user, ip_address=client_ip(request), target=organisation)
        db.commit()
    return OrganisationView.of(organisation)


@router.get("/organisation/logo", response_model=None)
def logo(current: Current, db: DbSession) -> Response:
    """L'image du logo, pour les membres connectés."""
    organisation = _organisation(db, current)
    file = db.get(StoredFile, organisation.logo_file_id) if organisation.logo_file_id else None
    if file is None:
        raise ApiException(404, "Cette organisation n'a pas de logo.", "logo_not_found")
    if file.provider != storage.LOCAL:
        return RedirectResponse(file.secure_url, status_code=302)
    try:
        content = storage.read_local(file.public_id)
    except (OSError, ValueError):
        raise ApiException(404, "Le fichier du logo est introuvable.", "logo_not_found") from None
    return Response(
        content,
        media_type=file.mime_type,
        # L'adresse change avec chaque nouveau logo (?v=) : le navigateur peut le garder en cache.
        headers={"Cache-Control": "private, max-age=86400", "X-Content-Type-Options": "nosniff"},
    )


# ── Types de réunion ──


@router.get("/organisation/meeting-types")
def meeting_types(current: Current, db: DbSession) -> MeetingTypesView:
    return MeetingTypesView(names=list_meeting_types(db, current.organisation_id))


@router.put("/organisation/meeting-types")
def update_meeting_types(
    data: MeetingTypesInput, request: Request, current: Secretariat, db: DbSession
) -> MeetingTypesView:
    """Remplace la liste. Les doublons ne sont gardés qu'une fois."""
    replace_meeting_types(db, current.organisation_id, data.names)
    log_action(db, "organisation.meeting_types_updated", actor=current.user, ip_address=client_ip(request))
    db.commit()
    return MeetingTypesView(names=list_meeting_types(db, current.organisation_id))


# ── Onboarding ──


@router.get("/onboarding")
def onboarding(current: Secretariat, db: DbSession) -> OnboardingView:
    return OnboardingView.of(onboarding_of(db, _organisation(db, current)))


@router.post("/onboarding/complete")
def finish_onboarding(request: Request, current: Secretariat, db: DbSession) -> OnboardingView:
    """Exige un mandat actif et au moins une commission. Sans effet si c'est déjà fait."""
    organisation = _organisation(db, current)
    already = organisation.onboarding_completed_at is not None
    state = complete_onboarding(db, organisation)
    if not already:
        log_action(db, "organisation.onboarding_completed", actor=current.user, ip_address=client_ip(request), target=organisation)
        db.commit()
    return OnboardingView.of(state)
