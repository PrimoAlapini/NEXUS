"""Texte généré de chaque partie du brouillon (lot 5)

Garde le texte tel que NEXUS l'a rédigé à partir des réponses. Si le corps diffère,
l'auteur l'a corrigé : une nouvelle rédaction ne le réécrit pas.

Revision ID: a3c5e7d9f1b2
Revises: 15b29ad95d59
Create Date: 2026-12-26 15:00:00

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = 'a3c5e7d9f1b2'
down_revision: Union[str, Sequence[str], None] = '15b29ad95d59'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column('document_sections', sa.Column('generated_body', sa.Text(), nullable=True))


def downgrade() -> None:
    op.drop_column('document_sections', 'generated_body')
