from sqlalchemy import BigInteger, CheckConstraint, ForeignKey, Index, String, Text
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import Base, IdMixin, TimestampMixin


class StoredFile(IdMixin, TimestampMixin, Base):
    """Fichier déposé sur Cloudinary (logo, modèle Word, Word signé, tracé de signature).

    La base ne garde que la référence Cloudinary et l'empreinte, jamais le contenu.
    """

    __tablename__ = "files"
    __table_args__ = (
        Index(
            "uq_files_cloudinary_asset",
            "provider",
            "resource_type",
            "delivery_type",
            "public_id",
            unique=True,
        ),
        CheckConstraint("resource_type IN ('image', 'raw')", name="resource_type"),
        CheckConstraint("size_bytes >= 0", name="size_positive"),
    )

    organisation_id: Mapped[int | None] = mapped_column(
        ForeignKey("organisations.id", use_alter=True), index=True
    )
    uploaded_by_id: Mapped[int | None] = mapped_column(ForeignKey("users.id", use_alter=True))
    provider: Mapped[str] = mapped_column(String(20), server_default="cloudinary")
    public_id: Mapped[str] = mapped_column(String(255))
    # « image » pour logos et tracés, « raw » pour les .docx.
    resource_type: Mapped[str] = mapped_column(String(10))
    # « upload » (public) ou « authenticated » (URL signée, pour les documents).
    delivery_type: Mapped[str] = mapped_column(String(20), server_default="upload")
    secure_url: Mapped[str] = mapped_column(Text)
    original_filename: Mapped[str | None] = mapped_column(String(255))
    mime_type: Mapped[str] = mapped_column(String(100))
    size_bytes: Mapped[int] = mapped_column(BigInteger)
    sha256: Mapped[str] = mapped_column(String(64))
