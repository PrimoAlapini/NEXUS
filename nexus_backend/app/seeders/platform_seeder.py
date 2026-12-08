"""Compte Super Admin de la plateforme (hors organisation)."""

from datetime import UTC, datetime

from sqlalchemy.orm import Session

from app.core.security import hash_password
from app.models import User
from app.models.enums import AccountStatus
from app.seeders.helpers import upsert

SUPER_ADMIN_EMAIL = "nora@nexus.test"


def seed_platform(db: Session, password: str) -> User:
    return upsert(
        db,
        User,
        {"email": SUPER_ADMIN_EMAIL, "deleted_at": None},
        first_name="Nora",
        last_name="Bensaïd",
        status=AccountStatus.ACTIVE,
        is_super_admin=True,
        is_org_admin=False,
        organisation_id=None,
        create_only={"password_hash": hash_password(password), "activated_at": datetime.now(UTC)},
    )
