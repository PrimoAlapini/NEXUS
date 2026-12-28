"""Procuration (membres) et vérification publique d'un code (sans connexion)."""

from typing import Annotated

from fastapi import APIRouter, Path, Request, Response

from app.core.auth import Current, DbSession, client_ip
from app.models.journal import log_action
from app.models.proxies import ProxyRequest, generate_proxy
from app.models.templates import DOCX_MIME
from app.models.verification import verify
from app.views.public import ProxyInput, VerificationView

router = APIRouter(tags=["procuration et vérification"])


@router.post("/proxies", response_model=None)
def proxy(data: ProxyInput, request: Request, current: Current, db: DbSession) -> Response:
    """Renvoie le Word de la procuration. Aucun document n'est enregistré, seul le journal en garde trace."""
    current.organisation_id  # le Super Admin n'a pas d'organisation : 403
    word, beneficiary = generate_proxy(
        db,
        current.user,
        ProxyRequest(
            beneficiary_id=data.beneficiary_id,
            meeting=data.meeting,
            meeting_date=data.meeting_date,
            place=data.place,
            scope=data.scope,
        ),
    )
    log_action(
        db,
        "proxy.generated",
        actor=current.user,
        ip_address=client_ip(request),
        data={
            "beneficiary_id": beneficiary.id,
            "meeting": data.meeting,
            "meeting_date": data.meeting_date.isoformat(),
        },
    )
    db.commit()
    return Response(
        word,
        media_type=DOCX_MIME,
        headers={
            "Content-Disposition": f'attachment; filename="procuration-{data.meeting_date.isoformat()}.docx"',
            "Cache-Control": "private, no-store",
        },
    )


@router.get("/verification/{code}")
def verification(
    code: Annotated[str, Path(max_length=20)], request: Request, db: DbSession
) -> VerificationView:
    """Sans connexion. Jamais le contenu du document ; signale une version remplacée."""
    return VerificationView.of(verify(db, code, client_ip(request)))
