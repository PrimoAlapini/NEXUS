"""Configuration lue dans les variables d'environnement (fichier .env en local)."""

import os
from dataclasses import dataclass, field

from dotenv import load_dotenv

load_dotenv()


def _list(name: str, default: str) -> list[str]:
    return [item.strip() for item in os.getenv(name, default).split(",") if item.strip()]


def _bool(name: str, default: bool) -> bool:
    value = os.getenv(name, "").strip().lower()
    return value in ("1", "true", "yes", "oui") if value else default


ENVIRONMENT = os.getenv("APP_ENV", "local")


@dataclass(frozen=True)
class Settings:
    app_name: str = os.getenv("APP_NAME", "NEXUS API")
    environment: str = ENVIRONMENT
    debug: bool = _bool("APP_DEBUG", False)
    database_url: str = os.getenv(
        "DATABASE_URL", "postgresql+psycopg://nexus:nexus@localhost:5432/nexus"
    )
    cors_origins: list[str] = field(
        default_factory=lambda: _list("CORS_ORIGINS", "http://localhost:5173")
    )

    # Adresse du frontend, pour les liens envoyés par e-mail.
    frontend_url: str = os.getenv("FRONTEND_URL", "http://localhost:5173").rstrip("/")

    # Session : prolongée à chaque utilisation. Cookies « Secure » (HTTPS) en production.
    session_days: int = int(os.getenv("SESSION_DAYS", "7"))
    cookie_secure: bool = _bool("COOKIE_SECURE", ENVIRONMENT == "production")

    # E-mails : sans SMTP_HOST, le message s'affiche dans la console (local uniquement).
    smtp_host: str = os.getenv("SMTP_HOST", "")
    smtp_port: int = int(os.getenv("SMTP_PORT", "587"))
    smtp_user: str = os.getenv("SMTP_USER", "")
    smtp_password: str = os.getenv("SMTP_PASSWORD", "")
    smtp_starttls: bool = _bool("SMTP_STARTTLS", True)
    mail_from: str = os.getenv("MAIL_FROM", "NEXUS <no-reply@nexus.test>")

    @property
    def is_production(self) -> bool:
        return self.environment == "production"


settings = Settings()
