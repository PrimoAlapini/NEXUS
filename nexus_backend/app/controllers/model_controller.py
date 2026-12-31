"""Espace du Super Admin : modèles généraux (YAML), communs à toutes les organisations (lot 8)."""

from typing import Annotated
from urllib.parse import quote

from fastapi import APIRouter, Depends, Path, Request, Response
from sqlalchemy.exc import IntegrityError

from app.core.auth import CurrentAccount, DbSession, client_ip, require_roles
from app.core.errors import ApiException
from app.core.uploads import ReceivedFile, file_body
from app.models.access import Role
from app.models.general_model import GeneralModel
from app.models.general_models import (
    MODEL_LIMIT,
    activate_model,
    delete_model,
    list_models,
    model_in_use,
    model_not_found,
    publish_model,
)
from app.models.journal import log_action
from app.views.platform import GeneralModelDetail, GeneralModelView

router = APIRouter(prefix="/admin/models", tags=["super admin"])

SuperAdmin = Annotated[CurrentAccount, Depends(require_roles(Role.SUPER_ADMIN))]


def _model(
    _: SuperAdmin, db: DbSession, model_id: Annotated[int, Path(ge=1, le=2**63 - 1)]
) -> GeneralModel:
    model = db.get(GeneralModel, model_id)
    if model is None:
        raise model_not_found()
    return model


Target = Annotated[GeneralModel, Depends(_model)]


def _log(db: DbSession, request: Request, current: CurrentAccount, action: str, model: GeneralModel) -> None:
    log_action(
        db,
        action,
        actor=current.user,
        ip_address=client_ip(request),
        data={"model_id": model.id, "type": model.document_type.value, "version": model.version},
    )


@router.get("")
def index(_: SuperAdmin, db: DbSession) -> list[GeneralModelView]:
    """Toutes les versions, par type puis de la plus récente à la plus ancienne."""
    return [GeneralModelView.of(model, in_use=model_in_use(db, model)) for model in list_models(db)]


@router.post("", status_code=201)
def upload(
    # Les droits d'abord : le fichier n'est lu qu'ensuite.
    current: SuperAdmin,
    upload: Annotated[ReceivedFile, Depends(file_body(MODEL_LIMIT))],
    request: Request,
    db: DbSession,
) -> GeneralModelDetail:
    """Dépose un fichier YAML (envoyé tel quel dans le corps). Son `document_type` dit quel modèle
    il remplace : il devient la version active ; les documents déjà créés gardent la leur."""
    try:
        source = upload.content.decode("utf-8-sig")
    except UnicodeDecodeError:
        raise ApiException(422, "Ce fichier n'est pas un texte UTF-8.", "model_invalid") from None
    try:
        model = publish_model(db, source, file_name=upload.filename, created_by_id=current.user.id)
    except IntegrityError:
        db.rollback()
        raise ApiException(
            409, "Une autre version vient d'être publiée. Rechargez la page.", "model_conflict"
        ) from None
    _log(db, request, current, "model.published", model)
    db.commit()
    return GeneralModelDetail.detail(model, in_use=False)


@router.get("/{model_id}")
def show(model: Target, db: DbSession) -> GeneralModelDetail:
    return GeneralModelDetail.detail(model, in_use=model_in_use(db, model))


@router.get("/{model_id}/source", response_model=None)
def source(model: Target) -> Response:
    """Le YAML tel qu'il a été déposé, à modifier puis à téléverser de nouveau."""
    name = model.file_name if model.file_name.endswith((".yaml", ".yml")) else f"{model.file_name}.yaml"
    return Response(
        model.source.encode("utf-8"),
        media_type="application/yaml; charset=utf-8",
        headers={
            "Content-Disposition": f"attachment; filename*=UTF-8''{quote(name)}",
            "Cache-Control": "private, no-store",
        },
    )


@router.post("/{model_id}/activate")
def activate(model: Target, request: Request, current: SuperAdmin, db: DbSession) -> GeneralModelDetail:
    """Remet cette version en service à la place de la version active du même type."""
    activate_model(db, model)
    _log(db, request, current, "model.activated", model)
    db.commit()
    return GeneralModelDetail.detail(model, in_use=model_in_use(db, model))


@router.delete("/{model_id}", status_code=204)
def remove(model: Target, request: Request, current: SuperAdmin, db: DbSession) -> Response:
    """Refusé si un document utilise cette version (409 `model_in_use`)."""
    _log(db, request, current, "model.deleted", model)
    delete_model(db, model)
    db.commit()
    return Response(status_code=204)
