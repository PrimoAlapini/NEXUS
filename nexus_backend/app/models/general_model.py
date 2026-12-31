from typing import Any

from sqlalchemy import ForeignKey, Index, Integer, String, Text, UniqueConstraint, text
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import Base, IdMixin, TimestampMixin, pg_enum
from app.models.enums import DocumentType


class GeneralModel(IdMixin, TimestampMixin, Base):
    """Modèle général d'un type de document (questionnaire et rubriques), commun à toutes les
    organisations et géré par le Super Admin. Déposé en YAML ; une version utilisée par un
    document n'est jamais modifiée."""

    __tablename__ = "general_models"
    __table_args__ = (
        UniqueConstraint("document_type", "version"),
        Index(
            "uq_general_models_one_active",
            "document_type",
            unique=True,
            postgresql_where=text("is_active"),
        ),
    )

    document_type: Mapped[DocumentType] = mapped_column(pg_enum(DocumentType, "document_type"))
    version: Mapped[int] = mapped_column(Integer)
    title: Mapped[str] = mapped_column(String(150))
    file_name: Mapped[str] = mapped_column(String(255))
    # Le YAML tel que déposé, et sa lecture contrôlée (voir app/models/general_models.py).
    source: Mapped[str] = mapped_column(Text)
    definition: Mapped[dict[str, Any]] = mapped_column(JSONB)
    is_active: Mapped[bool] = mapped_column(server_default=text("false"))
    created_by_id: Mapped[int | None] = mapped_column(ForeignKey("users.id"))
