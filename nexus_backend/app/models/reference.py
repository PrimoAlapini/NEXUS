"""Références des documents signés : `<ORGANISATION>-<TYPE>-<MANDAT>-<ANNÉE>-<NUMÉRO>`.

Exemple : `SILLAGE-DPJ-2026-2026-015` (mandat « 2026 », année 2026, 15e DPJ signé).
La numérotation repart à 1 pour chaque mandat, chaque type de document et chaque année.
"""

import re
import unicodedata

from sqlalchemy import ForeignKey, Integer, SmallInteger, text
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Mapped, Session, mapped_column

from app.models.base import Base, pg_enum
from app.models.enums import DocumentType

MANDATE_CODE_MAX_LENGTH = 20


class ReferenceCounter(Base):
    """Dernier numéro attribué, par mandat, type de document et année."""

    __tablename__ = "reference_counters"

    mandate_id: Mapped[int] = mapped_column(
        ForeignKey("mandates.id", ondelete="CASCADE"), primary_key=True
    )
    document_type: Mapped[DocumentType] = mapped_column(
        pg_enum(DocumentType, "document_type"), primary_key=True
    )
    year: Mapped[int] = mapped_column(SmallInteger, primary_key=True)
    last_number: Mapped[int] = mapped_column(Integer, server_default=text("0"))


def mandate_code(mandate_name: str) -> str:
    """Code du mandat dans la référence : majuscules sans accents, lettres et chiffres seulement.

    « 2026 » → `2026`, « 2025-2026 » → `20252026`, « Mandat été 26 » → `MANDATETE26`.
    """
    ascii_name = unicodedata.normalize("NFKD", mandate_name).encode("ascii", "ignore").decode()
    code = re.sub(r"[^A-Z0-9]+", "", ascii_name.upper())[:MANDATE_CODE_MAX_LENGTH]
    if not code:
        raise ValueError(f"Le nom du mandat « {mandate_name} » ne contient ni lettre ni chiffre.")
    return code


def build_reference(
    organisation_code: str,
    document_type: DocumentType,
    mandate_name: str,
    year: int,
    number: int,
) -> str:
    """Assemble la référence. Le numéro a au moins 3 chiffres (`015`, puis `1000` au-delà de 999)."""
    return (
        f"{organisation_code}-{document_type.value}-{mandate_code(mandate_name)}"
        f"-{year}-{number:03d}"
    )


def next_reference_number(
    db: Session, mandate_id: int, document_type: DocumentType, year: int
) -> int:
    """Réserve le numéro suivant, sans trou ni doublon même si deux signatures sont simultanées.

    Un seul ordre SQL (INSERT … ON CONFLICT DO UPDATE … RETURNING) : la ligne du compteur est
    verrouillée jusqu'à la fin de la transaction. À appeler dans la transaction de la signature,
    pour qu'un échec de signature annule aussi le numéro.
    """
    statement = (
        insert(ReferenceCounter)
        .values(mandate_id=mandate_id, document_type=document_type, year=year, last_number=1)
        .on_conflict_do_update(
            index_elements=["mandate_id", "document_type", "year"],
            set_={"last_number": ReferenceCounter.last_number + 1},
        )
        .returning(ReferenceCounter.last_number)
    )
    return db.execute(statement).scalar_one()
