from fastapi import APIRouter, Depends
from sqlalchemy import text
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.database import get_db
from app.views.health import HealthView

router = APIRouter(tags=["health"])


@router.get("/health", response_model=HealthView)
def health(db: Session = Depends(get_db)) -> HealthView:
    """État de l'API et de la connexion à la base."""
    try:
        db.execute(text("SELECT 1"))
        database = "ok"
    except SQLAlchemyError:
        database = "unavailable"
    return HealthView(
        status="ok",
        app=settings.app_name,
        environment=settings.environment,
        database=database,
    )
