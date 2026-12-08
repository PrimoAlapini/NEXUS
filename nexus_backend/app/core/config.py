"""Configuration lue dans les variables d'environnement (fichier .env en local)."""

import os
from dataclasses import dataclass, field

from dotenv import load_dotenv

load_dotenv()


def _list(name: str, default: str) -> list[str]:
    return [item.strip() for item in os.getenv(name, default).split(",") if item.strip()]


@dataclass(frozen=True)
class Settings:
    app_name: str = os.getenv("APP_NAME", "NEXUS API")
    environment: str = os.getenv("APP_ENV", "local")
    debug: bool = os.getenv("APP_DEBUG", "false").lower() == "true"
    database_url: str = os.getenv(
        "DATABASE_URL", "postgresql+psycopg://nexus:nexus@localhost:5432/nexus"
    )
    cors_origins: list[str] = field(
        default_factory=lambda: _list("CORS_ORIGINS", "http://localhost:5173")
    )


settings = Settings()
