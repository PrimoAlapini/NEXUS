"""Configuration lue dans les variables d'environnement (fichier .env en local)."""

import os
from dataclasses import dataclass, field
from pathlib import Path

from dotenv import load_dotenv

load_dotenv()


def _list(name: str, default: str) -> list[str]:
    return [item.strip() for item in os.getenv(name, default).split(",") if item.strip()]


def _bool(name: str, default: bool) -> bool:
    value = os.getenv(name, "").strip().lower()
    return value in ("1", "true", "yes", "oui") if value else default


ENVIRONMENT = os.getenv("APP_ENV", "local")
ROOT = Path(__file__).resolve().parents[2]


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

    # Fichiers : Cloudinary si les trois clés sont remplies, sinon STORAGE_DIR (hors production).
    cloudinary_cloud_name: str = os.getenv("CLOUDINARY_CLOUD_NAME", "")
    cloudinary_api_key: str = os.getenv("CLOUDINARY_API_KEY", "")
    cloudinary_api_secret: str = os.getenv("CLOUDINARY_API_SECRET", "")
    storage_dir: Path = Path(os.getenv("STORAGE_DIR", "") or ROOT / "storage")

    @property
    def cloudinary_configured(self) -> bool:
        return bool(
            self.cloudinary_cloud_name and self.cloudinary_api_key and self.cloudinary_api_secret
        )

    @property
    def is_production(self) -> bool:
        return self.environment == "production"


settings = Settings()
