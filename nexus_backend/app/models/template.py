from sqlalchemy import ForeignKey, Index, Integer, String, UniqueConstraint, text
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import Base, IdMixin, TimestampMixin, pg_enum
from app.models.enums import DocumentType


class DocumentTemplate(IdMixin, TimestampMixin, Base):
    """Gabarit : le Word de sortie d'un type de document, propre à chaque organisation, versionné.

    Le questionnaire et les rubriques viennent du modèle général (`GeneralModel`), commun à toutes
    les organisations. Une version publiée n'est jamais modifiée.
    """

    __tablename__ = "document_templates"
    __table_args__ = (
        UniqueConstraint("organisation_id", "document_type", "version"),
        Index(
            "uq_document_templates_one_active",
            "organisation_id",
            "document_type",
            unique=True,
            postgresql_where=text("is_active"),
        ),
    )

    organisation_id: Mapped[int] = mapped_column(ForeignKey("organisations.id"))
    document_type: Mapped[DocumentType] = mapped_column(pg_enum(DocumentType, "document_type"))
    version: Mapped[int] = mapped_column(Integer)
    title: Mapped[str] = mapped_column(String(150))
    file_id: Mapped[int] = mapped_column(ForeignKey("files.id"))
    is_active: Mapped[bool] = mapped_column(server_default=text("false"))
    created_by_id: Mapped[int | None] = mapped_column(ForeignKey("users.id"))
