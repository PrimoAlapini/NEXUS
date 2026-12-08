from datetime import date

from sqlalchemy import CheckConstraint, Date, ForeignKey, Index, SmallInteger, String, UniqueConstraint, text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import Base, IdMixin, TimestampMixin


class Mandate(IdMixin, TimestampMixin, Base):
    """Un mandat d'une organisation. Le SG choisit le mandat actif (un seul à la fois)."""

    __tablename__ = "mandates"
    __table_args__ = (
        UniqueConstraint("organisation_id", "name"),
        Index(
            "uq_mandates_one_active",
            "organisation_id",
            unique=True,
            postgresql_where=text("is_active"),
        ),
        CheckConstraint("end_date > start_date", name="dates_order"),
        # Le nom donne le code du mandat dans les références (voir app/models/reference.py).
        CheckConstraint("name ~ '[A-Za-z0-9]'", name="name_has_alnum"),
    )

    organisation_id: Mapped[int] = mapped_column(ForeignKey("organisations.id"))
    name: Mapped[str] = mapped_column(String(50))
    start_date: Mapped[date] = mapped_column(Date)
    end_date: Mapped[date] = mapped_column(Date)
    is_active: Mapped[bool] = mapped_column(server_default=text("false"))

    organisation: Mapped["Organisation"] = relationship(back_populates="mandates")  # noqa: F821
    commissions: Mapped[list["Commission"]] = relationship(
        back_populates="mandate", order_by="Commission.position"
    )


class Commission(IdMixin, TimestampMixin, Base):
    """Commission créée par le SG pour un mandat. Leur nombre et leurs noms varient."""

    __tablename__ = "commissions"
    __table_args__ = (UniqueConstraint("mandate_id", "name"),)

    mandate_id: Mapped[int] = mapped_column(ForeignKey("mandates.id", ondelete="CASCADE"), index=True)
    name: Mapped[str] = mapped_column(String(100))
    position: Mapped[int] = mapped_column(SmallInteger, server_default=text("0"))
    # L'officier (responsable) de la commission pour ce mandat. Un officier peut en tenir plusieurs.
    officer_id: Mapped[int | None] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"), index=True
    )

    mandate: Mapped[Mandate] = relationship(back_populates="commissions")


class ProjectLeadAssignment(IdMixin, TimestampMixin, Base):
    """Directeur de projet (DP) déclaré pour un mandat."""

    __tablename__ = "project_lead_assignments"
    __table_args__ = (UniqueConstraint("mandate_id", "user_id"),)

    mandate_id: Mapped[int] = mapped_column(ForeignKey("mandates.id", ondelete="CASCADE"))
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)


class MeetingType(IdMixin, TimestampMixin, Base):
    """Type de réunion proposé dans les procurations."""

    __tablename__ = "meeting_types"
    __table_args__ = (UniqueConstraint("organisation_id", "name"),)

    organisation_id: Mapped[int] = mapped_column(ForeignKey("organisations.id"))
    name: Mapped[str] = mapped_column(String(120))
    position: Mapped[int] = mapped_column(SmallInteger, server_default=text("0"))
