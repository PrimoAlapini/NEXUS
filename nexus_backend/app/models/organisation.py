from datetime import datetime

from sqlalchemy import CheckConstraint, DateTime, ForeignKey, Index, String, text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import Base, IdMixin, SoftDeleteMixin, TimestampMixin, pg_enum
from app.models.enums import OrganisationStatus


class Organisation(IdMixin, TimestampMixin, SoftDeleteMixin, Base):
    """Un espace documentaire, créé par le Super Admin puis configuré par son SG (onboarding)."""

    __tablename__ = "organisations"
    __table_args__ = (
        # Le sigle d'une organisation supprimée peut être réutilisé.
        Index("uq_organisations_code", "code", unique=True, postgresql_where=text("deleted_at IS NULL")),
        CheckConstraint("code ~ '^[A-Z0-9]{2,20}$'", name="code_format"),
        CheckConstraint("currency ~ '^[A-Z]{3}$'", name="currency_format"),
    )

    name: Mapped[str] = mapped_column(String(150))
    # Sigle repris dans les références et les noms de fichiers (ex. SILLAGE).
    code: Mapped[str] = mapped_column(String(20))
    status: Mapped[OrganisationStatus] = mapped_column(
        pg_enum(OrganisationStatus, "organisation_status"),
        server_default=OrganisationStatus.ACTIVE.value,
    )
    currency: Mapped[str] = mapped_column(String(3), server_default="EUR")
    commission_label: Mapped[str] = mapped_column(String(60), server_default="Commission")
    commission_head_label: Mapped[str] = mapped_column(String(60), server_default="Responsable")
    validator_label: Mapped[str] = mapped_column(String(60), server_default="Secrétariat général")
    logo_file_id: Mapped[int | None] = mapped_column(
        ForeignKey("files.id", use_alter=True, ondelete="SET NULL")
    )
    created_by_id: Mapped[int | None] = mapped_column(ForeignKey("users.id", use_alter=True))
    # Null tant que le SG n'a pas terminé l'onboarding (identité, mandat, commissions, modèles, membres).
    onboarding_completed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))

    users: Mapped[list["User"]] = relationship(  # noqa: F821
        back_populates="organisation", foreign_keys="User.organisation_id"
    )
    mandates: Mapped[list["Mandate"]] = relationship(back_populates="organisation")  # noqa: F821
