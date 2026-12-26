"""Écriture du journal `audit_logs`, et limitation des tentatives qui s'appuie dessus."""

from datetime import UTC, datetime, timedelta
from typing import Any

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models.audit import AuditLog
from app.models.document import Document
from app.models.organisation import Organisation
from app.models.user import User

LOGIN_FAILED = "auth.login_failed"
PASSWORD_RESET_REQUESTED = "auth.password_reset_requested"


def log_action(
    db: Session,
    action: str,
    *,
    actor: User | None = None,
    ip_address: str | None = None,
    target: Organisation | User | Document | None = None,
    data: dict[str, Any] | None = None,
) -> None:
    """Ajoute une ligne au journal. Ne jamais y mettre de mot de passe ni de jeton.

    La ligne est rattachée à l'organisation visée, sinon à celle de l'auteur.
    """
    if isinstance(target, Organisation):
        organisation_id = target.id
    else:
        account = target or actor
        organisation_id = account.organisation_id if account else None
    db.add(
        AuditLog(
            action=action,
            actor_id=actor.id if actor else None,
            organisation_id=organisation_id,
            target_type=target.__tablename__ if target else None,
            target_id=target.id if target else None,
            ip_address=ip_address,
            data=data,
        )
    )


def count_recent(
    db: Session, action: str, window: timedelta, *, ip_address: str | None, email: str | None = None
) -> int:
    """Nombre de fois où cette action a eu lieu récemment depuis cette adresse IP."""
    statement = (
        select(func.count())
        .select_from(AuditLog)
        .where(
            AuditLog.action == action,
            AuditLog.created_at > datetime.now(UTC) - window,
            AuditLog.ip_address.is_not_distinct_from(ip_address),
        )
    )
    if email is not None:
        statement = statement.where(AuditLog.data["email"].astext == email)
    return db.scalar(statement) or 0
