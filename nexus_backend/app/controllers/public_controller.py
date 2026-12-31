"""Procuration (membres) et vérification publique d'un code (sans connexion)."""

from datetime import UTC, datetime
from typing import Annotated

from fastapi import APIRouter, Path, Request, Response

from app.core.auth import Current, DbSession, client_ip
from app.models.journal import log_action
from app.models.proxies import generate_proxy, proxy_model
from app.models.templates import DOCX_MIME
from app.models.verification import verify
from app.views.documents import QuestionAnswer
from app.views.public import ProxyInput, ProxyModelView, VerificationView

router = APIRouter(tags=["procuration et vérification"])


@router.get("/proxies/model")
def proxy_form(current: Current, db: DbSession) -> ProxyModelView:
    """Les champs du formulaire de procuration, tels que le modèle publié les décrit."""
    current.organisation_id
    model = proxy_model(db)
    return ProxyModelView(
        version=model.version,
        fields=[QuestionAnswer.of(question, {}, None) for question in model.definition["questions"]],
        fixed_text=model.definition["fixed_text"]["text"],
    )


@router.post("/proxies", response_model=None)
def proxy(data: ProxyInput, request: Request, current: Current, db: DbSession) -> Response:
    """Renvoie le Word de la procuration. Aucun document n'est enregistré, seul le journal en garde trace."""
    current.organisation_id  # le Super Admin n'a pas d'organisation : 403
    word, values = generate_proxy(db, current.user, current.access, data.values)
    log_action(
        db,
        "proxy.generated",
        actor=current.user,
        ip_address=client_ip(request),
        data={"fields": sorted(code for code, value in data.values.items() if value)},
    )
    db.commit()
    day = datetime.now(UTC).date().isoformat()
    return Response(
        word,
        media_type=DOCX_MIME,
        headers={
            "Content-Disposition": f'attachment; filename="procuration-{day}.docx"',
            "Cache-Control": "private, no-store",
        },
    )


@router.get("/verification/{code}")
def verification(
    code: Annotated[str, Path(max_length=20)], request: Request, db: DbSession
) -> VerificationView:
    """Sans connexion. Jamais le contenu du document ; signale une version remplacée."""
    return VerificationView.of(verify(db, code, client_ip(request)))
