"""Modèles généraux (YAML) et gabarits (lot 8)

Le questionnaire et les rubriques viennent désormais d'un modèle général commun à toutes les
organisations (`general_models`), géré par le Super Admin. Les questions propres à chaque
organisation disparaissent (`template_questions`) ; `document_templates` ne garde que le Word
de sortie (le gabarit).

Décision D11 (option A) : les documents existants sont des essais, ils sont supprimés avec
leurs versions, réponses, textes, signatures et décisions, ainsi que les compteurs de référence.

Revision ID: c7e1a2b4d6f8
Revises: a3c5e7d9f1b2
Create Date: 2026-12-31 10:00:00

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql


revision: str = 'c7e1a2b4d6f8'
down_revision: Union[str, Sequence[str], None] = 'a3c5e7d9f1b2'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def _delete_documents() -> None:
    op.execute("DELETE FROM reviews")
    # Les fichiers signés (Word et tracé) sont retirés avec leurs signatures.
    op.execute(
        "WITH removed AS (DELETE FROM signatures RETURNING signature_image_file_id, document_file_id) "
        "DELETE FROM files WHERE id IN "
        "(SELECT signature_image_file_id FROM removed UNION SELECT document_file_id FROM removed)"
    )
    op.execute("UPDATE documents SET project_id = NULL")
    op.execute("DELETE FROM documents")  # versions, réponses et textes en cascade
    op.execute("DELETE FROM reference_counters")


def upgrade() -> None:
    _delete_documents()

    op.create_table('general_models',
    sa.Column('id', sa.BigInteger(), sa.Identity(always=False), nullable=False),
    sa.Column('document_type', postgresql.ENUM('DPJ', 'RMC', 'RPJ', 'PRO', name='document_type', create_type=False), nullable=False),
    sa.Column('version', sa.Integer(), nullable=False),
    sa.Column('title', sa.String(length=150), nullable=False),
    sa.Column('file_name', sa.String(length=255), nullable=False),
    sa.Column('source', sa.Text(), nullable=False),
    sa.Column('definition', postgresql.JSONB(astext_type=sa.Text()), nullable=False),
    sa.Column('is_active', sa.Boolean(), server_default=sa.text('false'), nullable=False),
    sa.Column('created_by_id', sa.BigInteger(), nullable=True),
    sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
    sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
    sa.ForeignKeyConstraint(['created_by_id'], ['users.id'], name=op.f('fk_general_models_created_by_id_users')),
    sa.PrimaryKeyConstraint('id', name=op.f('pk_general_models')),
    sa.UniqueConstraint('document_type', 'version', name=op.f('uq_general_models_document_type_version'))
    )
    op.create_index('uq_general_models_one_active', 'general_models', ['document_type'], unique=True, postgresql_where=sa.text('is_active'))

    op.add_column('document_versions', sa.Column('model_id', sa.BigInteger(), nullable=False))
    op.create_foreign_key(op.f('fk_document_versions_model_id_general_models'), 'document_versions', 'general_models', ['model_id'], ['id'])
    op.create_index(op.f('ix_document_versions_model_id'), 'document_versions', ['model_id'], unique=False)

    op.drop_index(op.f('ix_document_answers_question_id'), table_name='document_answers')
    op.drop_constraint(op.f('uq_document_answers_version_id_question_id'), 'document_answers', type_='unique')
    op.drop_constraint(op.f('fk_document_answers_question_id_template_questions'), 'document_answers', type_='foreignkey')
    op.drop_column('document_answers', 'question_id')
    op.add_column('document_answers', sa.Column('question_code', sa.String(length=30), nullable=False))
    op.alter_column('document_answers', 'value', type_=postgresql.JSONB(astext_type=sa.Text()), postgresql_using='to_jsonb(value)')
    op.create_unique_constraint(op.f('uq_document_answers_version_id_question_code'), 'document_answers', ['version_id', 'question_code'])

    op.add_column('document_sections', sa.Column('code', sa.String(length=40), nullable=True))

    op.drop_table('template_questions')
    postgresql.ENUM(name='answer_type').drop(op.get_bind(), checkfirst=False)


def downgrade() -> None:
    _delete_documents()

    postgresql.ENUM('short', 'long', 'number', 'date', name='answer_type').create(op.get_bind(), checkfirst=False)
    op.create_table('template_questions',
    sa.Column('id', sa.BigInteger(), sa.Identity(always=False), nullable=False),
    sa.Column('template_id', sa.BigInteger(), nullable=False),
    sa.Column('position', sa.SmallInteger(), nullable=False),
    sa.Column('section', sa.String(length=120), nullable=False),
    sa.Column('key', sa.String(length=60), nullable=False),
    sa.Column('label', sa.String(length=255), nullable=False),
    sa.Column('answer_type', postgresql.ENUM('short', 'long', 'number', 'date', name='answer_type', create_type=False), nullable=False),
    sa.Column('required', sa.Boolean(), server_default=sa.text('false'), nullable=False),
    sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
    sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
    sa.ForeignKeyConstraint(['template_id'], ['document_templates.id'], name=op.f('fk_template_questions_template_id_document_templates'), ondelete='CASCADE'),
    sa.PrimaryKeyConstraint('id', name=op.f('pk_template_questions')),
    sa.UniqueConstraint('template_id', 'key', name=op.f('uq_template_questions_template_id_key')),
    sa.UniqueConstraint('template_id', 'position', name=op.f('uq_template_questions_template_id_position'))
    )

    op.drop_column('document_sections', 'code')

    op.drop_constraint(op.f('uq_document_answers_version_id_question_code'), 'document_answers', type_='unique')
    op.alter_column('document_answers', 'value', type_=sa.Text(), postgresql_using='value #>> \'{}\'')
    op.drop_column('document_answers', 'question_code')
    op.add_column('document_answers', sa.Column('question_id', sa.BigInteger(), nullable=False))
    op.create_foreign_key(op.f('fk_document_answers_question_id_template_questions'), 'document_answers', 'template_questions', ['question_id'], ['id'])
    op.create_unique_constraint(op.f('uq_document_answers_version_id_question_id'), 'document_answers', ['version_id', 'question_id'])
    op.create_index(op.f('ix_document_answers_question_id'), 'document_answers', ['question_id'], unique=False)

    op.drop_index(op.f('ix_document_versions_model_id'), table_name='document_versions')
    op.drop_constraint(op.f('fk_document_versions_model_id_general_models'), 'document_versions', type_='foreignkey')
    op.drop_column('document_versions', 'model_id')

    op.drop_index('uq_general_models_one_active', table_name='general_models', postgresql_where=sa.text('is_active'))
    op.drop_table('general_models')
