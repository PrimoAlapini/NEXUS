from datetime import datetime

from sqlalchemy import CheckConstraint, DateTime, ForeignKey, Index, String, text
from sqlalchemy.dialects.postgresql import CITEXT, INET
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import Base, IdMixin, SoftDeleteMixin, TimestampMixin, pg_enum
from app.models.enums import AccountStatus, TokenPurpose


class User(IdMixin, TimestampMixin, SoftDeleteMixin, Base):
    """Un compte. Rôles : voir docs/architecture-bdd.md §2 (calculés, pas de table de rôles)."""

    __tablename__ = "users"
    __table_args__ = (
        # E-mail unique sur toute la plateforme (hors comptes supprimés).
        Index("uq_users_email", "email", unique=True, postgresql_where=text("deleted_at IS NULL")),
        CheckConstraint("is_super_admin = (organisation_id IS NULL)", name="super_admin_outside_org"),
        CheckConstraint("status = 'invited' OR password_hash IS NOT NULL", name="password_when_active"),
    )

    organisation_id: Mapped[int | None] = mapped_column(ForeignKey("organisations.id"), index=True)
    email: Mapped[str] = mapped_column(CITEXT)
    first_name: Mapped[str | None] = mapped_column(String(100))
    last_name: Mapped[str | None] = mapped_column(String(100))
    password_hash: Mapped[str | None] = mapped_column(String(255))
    status: Mapped[AccountStatus] = mapped_column(
        pg_enum(AccountStatus, "account_status"), server_default=AccountStatus.INVITED.value
    )
    is_super_admin: Mapped[bool] = mapped_column(server_default=text("false"))
    is_org_admin: Mapped[bool] = mapped_column(server_default=text("false"))
    invited_by_id: Mapped[int | None] = mapped_column(ForeignKey("users.id"))
    activated_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    last_login_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))

    organisation: Mapped["Organisation | None"] = relationship(  # noqa: F821
        back_populates="users", foreign_keys=[organisation_id]
    )


class UserToken(IdMixin, TimestampMixin, Base):
    """Lien d'activation ou de réinitialisation. Seule l'empreinte du jeton est stockée."""

    __tablename__ = "user_tokens"

    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    purpose: Mapped[TokenPurpose] = mapped_column(pg_enum(TokenPurpose, "token_purpose"))
    token_hash: Mapped[str] = mapped_column(String(64), unique=True)
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    used_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))


class UserSession(TimestampMixin, Base):
    """Session ouverte par cookie. Supprimer les lignes d'un compte le déconnecte partout."""

    __tablename__ = "sessions"

    # Empreinte SHA-256 de l'identifiant porté par le cookie.
    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    csrf_token: Mapped[str] = mapped_column(String(64))
    ip_address: Mapped[str | None] = mapped_column(INET)
    user_agent: Mapped[str | None] = mapped_column(String(255))
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), index=True)
