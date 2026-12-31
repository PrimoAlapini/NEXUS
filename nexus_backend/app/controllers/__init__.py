"""C : routeurs FastAPI. Un fichier par ressource, regroupés dans `api_router`."""

from fastapi import APIRouter

from app.controllers import (
    auth_controller,
    document_controller,
    health_controller,
    mandate_controller,
    member_controller,
    model_controller,
    organisation_controller,
    platform_controller,
    public_controller,
    review_controller,
    template_controller,
)

api_router = APIRouter()
api_router.include_router(health_controller.router)
api_router.include_router(auth_controller.router)
api_router.include_router(platform_controller.router)
api_router.include_router(model_controller.router)
api_router.include_router(organisation_controller.router)
api_router.include_router(mandate_controller.router)
api_router.include_router(template_controller.router)
api_router.include_router(member_controller.router)
api_router.include_router(document_controller.router)
api_router.include_router(review_controller.router)
api_router.include_router(public_controller.router)
