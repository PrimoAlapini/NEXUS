from sqlalchemy import ForeignKey, Index, Integer, SmallInteger, String, UniqueConstraint, text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import Base, IdMixin, TimestampMixin, pg_enum
from app.models.enums import AnswerType, DocumentType


class DocumentTemplate(IdMixin, TimestampMixin, Base):
    """Modèle Word (gabarit) versionné. Une version publiée n'est jamais modifiée."""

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

    questions: Mapped[list["TemplateQuestion"]] = relationship(
        back_populates="template", order_by="TemplateQuestion.position", cascade="all, delete-orphan"
    )


class TemplateQuestion(IdMixin, TimestampMixin, Base):
    """Question du questionnaire d'un modèle, et rubrique du texte qu'elle alimente."""

    __tablename__ = "template_questions"
    __table_args__ = (
        UniqueConstraint("template_id", "position"),
        UniqueConstraint("template_id", "key"),
    )

    template_id: Mapped[int] = mapped_column(ForeignKey("document_templates.id", ondelete="CASCADE"))
    position: Mapped[int] = mapped_column(SmallInteger)
    section: Mapped[str] = mapped_column(String(120))
    key: Mapped[str] = mapped_column(String(60))
    label: Mapped[str] = mapped_column(String(255))
    answer_type: Mapped[AnswerType] = mapped_column(pg_enum(AnswerType, "answer_type"))
    required: Mapped[bool] = mapped_column(server_default=text("false"))

    template: Mapped[DocumentTemplate] = relationship(back_populates="questions")
