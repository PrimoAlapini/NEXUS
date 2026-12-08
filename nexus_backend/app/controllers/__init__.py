"""C : routeurs FastAPI. Un fichier par ressource, regroupés dans `api_router`."""

from fastapi import APIRouter

from app.controllers import health_controller

api_router = APIRouter()
api_router.include_router(health_controller.router)
