from datetime import date, datetime
from typing import Any

from sqlalchemy import (
    CheckConstraint,
    Date,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    SmallInteger,
    String,
    Text,
    UniqueConstraint,
    text,
)
from sqlalchemy.dialects.postgresql import INET, JSONB
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import Base, IdMixin, TimestampMixin, pg_enum
from app.models.enums import DocumentStatus, DocumentType, ReviewDecision


class Document(IdMixin, TimestampMixin, Base):
    """Un document (DPJ, RMC, RPJ) et son contexte. Le contenu est porté par ses versions.

    Un brouillon jamais signé peut être supprimé par son auteur (suppression réelle, en cascade).
    """

    __tablename__ = "documents"
    __table_args__ = (
        CheckConstraint("document_type <> 'PRO'", name="not_proxy"),
        CheckConstraint(
            "document_type <> 'RMC' OR (commission_id IS NOT NULL AND period_month IS NOT NULL)",
            name="rmc_context",
        ),
        CheckConstraint("document_type <> 'RPJ' OR project_id IS NOT NULL", name="rpj_project"),
        CheckConstraint(
            "period_month IS NULL OR EXTRACT(DAY FROM period_month) = 1", name="period_month_first_day"
        ),
        # Un seul rapport mensuel par commission et par mois.
        Index(
            "uq_documents_rmc_per_month",
            "commission_id",
            "period_month",
            unique=True,
            postgresql_where=text("document_type = 'RMC'"),
        ),
        Index("ix_documents_organisation_status", "organisation_id", "status"),
        Index("ix_documents_author_updated", "author_id", text("updated_at DESC")),
    )

    organisation_id: Mapped[int] = mapped_column(ForeignKey("organisations.id"))
    mandate_id: Mapped[int] = mapped_column(ForeignKey("mandates.id"), index=True)
    author_id: Mapped[int] = mapped_column(ForeignKey("users.id"))
    document_type: Mapped[DocumentType] = mapped_column(pg_enum(DocumentType, "document_type"))
    title: Mapped[str] = mapped_column(String(200))
    # Copie du statut de la dernière version, pour les listes.
    status: Mapped[DocumentStatus] = mapped_column(
        pg_enum(DocumentStatus, "document_status"), server_default=DocumentStatus.DRAFT.value
    )
    current_version: Mapped[int] = mapped_column(Integer, server_default=text("1"))
    # Attribuée à la première signature (voir app/models/reference.py) :
    # la suppression d'un brouillon ne laisse pas de trou dans la numérotation.
    reference: Mapped[str | None] = mapped_column(String(60), unique=True)
    commission_id: Mapped[int | None] = mapped_column(ForeignKey("commissions.id"), index=True)
    project_id: Mapped[int | None] = mapped_column(ForeignKey("documents.id"), index=True)
    planned_date: Mapped[date | None] = mapped_column(Date)
    period_month: Mapped[date | None] = mapped_column(Date)
    period_label: Mapped[str | None] = mapped_column(String(100))

    versions: Mapped[list["DocumentVersion"]] = relationship(
        back_populates="document", order_by="DocumentVersion.version", cascade="all, delete-orphan"
    )


class DocumentVersion(IdMixin, TimestampMixin, Base):
    """Une version d'un document : réponses, texte, signature et décision du SG."""

    __tablename__ = "document_versions"
    __table_args__ = (UniqueConstraint("document_id", "version"),)

    document_id: Mapped[int] = mapped_column(ForeignKey("documents.id", ondelete="CASCADE"))
    version: Mapped[int] = mapped_column(Integer)
    # Gabarit Word de l'organisation et modèle général (questionnaire, rubriques), figés.
    template_id: Mapped[int] = mapped_column(ForeignKey("document_templates.id"), index=True)
    model_id: Mapped[int] = mapped_column(ForeignKey("general_models.id"), index=True)
    status: Mapped[DocumentStatus] = mapped_column(
        pg_enum(DocumentStatus, "document_status"), server_default=DocumentStatus.DRAFT.value
    )
    draft_validated_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))

    document: Mapped[Document] = relationship(back_populates="versions")
    answers: Mapped[list["DocumentAnswer"]] = relationship(cascade="all, delete-orphan")
    sections: Mapped[list["DocumentSection"]] = relationship(
        order_by="DocumentSection.position", cascade="all, delete-orphan"
    )
    signature: Mapped["Signature | None"] = relationship(back_populates="version")
    review: Mapped["Review | None"] = relationship(back_populates="version")


# Index de la file « À valider » : versions soumises.
Index(
    "ix_document_versions_submitted",
    DocumentVersion.status,
    postgresql_where=text("status = 'submitted'"),
)


class DocumentAnswer(IdMixin, TimestampMixin, Base):
    """Réponse à une question du modèle général, rangée par son code (ex. `RC-02`).

    Texte, nombre, date ou heure : une chaîne. Tableau : une liste de lignes
    `{ code_colonne: texte }`.
    """

    __tablename__ = "document_answers"
    __table_args__ = (UniqueConstraint("version_id", "question_code"),)

    version_id: Mapped[int] = mapped_column(ForeignKey("document_versions.id", ondelete="CASCADE"))
    question_code: Mapped[str] = mapped_column(String(30))
    value: Mapped[Any] = mapped_column(JSONB)


class DocumentSection(IdMixin, TimestampMixin, Base):
    """Partie du texte rédigé : titre verrouillé, corps modifiable."""

    __tablename__ = "document_sections"
    __table_args__ = (UniqueConstraint("version_id", "position"),)

    version_id: Mapped[int] = mapped_column(ForeignKey("document_versions.id", ondelete="CASCADE"))
    position: Mapped[int] = mapped_column(SmallInteger)
    # Code de la rubrique dans le modèle général (ex. `essentiel`).
    code: Mapped[str | None] = mapped_column(String(40))
    title: Mapped[str] = mapped_column(String(150))
    body: Mapped[str] = mapped_column(Text, server_default="")
    # Texte rédigé par l'IA à partir des réponses. Si `body` en diffère, l'auteur l'a corrigé :
    # une nouvelle rédaction ne le réécrit pas.
    generated_body: Mapped[str | None] = mapped_column(Text)


class Signature(IdMixin, TimestampMixin, Base):
    """Signature d'une version : immuable. Bloque la suppression de la version (RESTRICT)."""

    __tablename__ = "signatures"
    __table_args__ = (CheckConstraint("verification_code ~ '^[A-Z0-9]{4}-[A-Z0-9]{4}$'", name="code_format"),)

    version_id: Mapped[int] = mapped_column(
        ForeignKey("document_versions.id", ondelete="RESTRICT"), unique=True
    )
    signer_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    # Copies figées au moment de la signature.
    signer_name: Mapped[str] = mapped_column(String(200))
    signer_role: Mapped[str] = mapped_column(String(150))
    signature_image_file_id: Mapped[int] = mapped_column(ForeignKey("files.id"))
    message: Mapped[str | None] = mapped_column(Text)
    verification_code: Mapped[str] = mapped_column(String(9), unique=True)
    document_file_id: Mapped[int] = mapped_column(ForeignKey("files.id"))
    # Empreinte du Word signé, pour la vérification publique par fichier.
    file_sha256: Mapped[str] = mapped_column(String(64), index=True)
    signed_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=text("now()"))
    ip_address: Mapped[str | None] = mapped_column(INET)

    version: Mapped[DocumentVersion] = relationship(back_populates="signature")


class Review(IdMixin, TimestampMixin, Base):
    """Décision du SG sur une version soumise."""

    __tablename__ = "reviews"
    __table_args__ = (
        CheckConstraint(
            "decision <> 'correction_requested' OR reason IS NOT NULL", name="reason_required"
        ),
    )

    version_id: Mapped[int] = mapped_column(
        ForeignKey("document_versions.id", ondelete="RESTRICT"), unique=True
    )
    reviewer_id: Mapped[int] = mapped_column(ForeignKey("users.id"))
    decision: Mapped[ReviewDecision] = mapped_column(pg_enum(ReviewDecision, "review_decision"))
    reason: Mapped[str | None] = mapped_column(Text)
    decided_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=text("now()"))

    version: Mapped[DocumentVersion] = relationship(back_populates="review")
