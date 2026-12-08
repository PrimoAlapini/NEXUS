"""Point d'entrée de l'API NEXUS.

Lancer en local : uvicorn app.main:app --reload --port 8000
(le frontend redirige /api vers http://localhost:8000).
"""

from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.controllers import api_router
from app.core.config import settings
from app.core.database import engine


@asynccontextmanager
async def lifespan(_: FastAPI) -> AsyncIterator[None]:
    yield
    engine.dispose()


def create_app() -> FastAPI:
    app = FastAPI(title=settings.app_name, debug=settings.debug, lifespan=lifespan)

    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins,
        allow_credentials=True,  # cookies de session
        allow_methods=["*"],
        allow_headers=["*"],
    )

    # Toutes les routes sous /api, comme l'attend le client Axios du frontend.
    app.include_router(api_router, prefix="/api")
    return app


app = create_app()
