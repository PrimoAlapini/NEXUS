"""Schéma initial de NEXUS (voir docs/architecture-bdd.md)

Revision ID: 15b29ad95d59
Revises: 
Create Date: 2026-12-08 17:10:06.354242

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql


# revision identifiers, used by Alembic.
revision: str = '15b29ad95d59'
down_revision: Union[str, Sequence[str], None] = None
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

# Types ENUM PostgreSQL, partagés entre plusieurs tables : créés une seule fois.
ENUMS = (
    postgresql.ENUM('active', 'disabled', name='organisation_status'),
    postgresql.ENUM('invited', 'active', 'disabled', name='account_status'),
    postgresql.ENUM('DPJ', 'RMC', 'RPJ', 'PRO', name='document_type'),
    postgresql.ENUM('activation', 'password_reset', name='token_purpose'),
    postgresql.ENUM('draft', 'ready', 'submitted', 'to_correct', 'archived', name='document_status'),
    postgresql.ENUM('short', 'long', 'number', 'date', name='answer_type'),
    postgresql.ENUM('archived', 'correction_requested', name='review_decision'),
)


def upgrade() -> None:
    """Crée tout le schéma NEXUS."""
    # E-mails insensibles à la casse (users.email).
    op.execute("CREATE EXTENSION IF NOT EXISTS citext")

    bind = op.get_bind()
    for enum in ENUMS:
        enum.create(bind, checkfirst=False)

    op.create_table('files',
    sa.Column('id', sa.BigInteger(), sa.Identity(always=False), nullable=False),
    sa.Column('organisation_id', sa.BigInteger(), nullable=True),
    sa.Column('uploaded_by_id', sa.BigInteger(), nullable=True),
    sa.Column('provider', sa.String(length=20), server_default='cloudinary', nullable=False),
    sa.Column('public_id', sa.String(length=255), nullable=False),
    sa.Column('resource_type', sa.String(length=10), nullable=False),
    sa.Column('delivery_type', sa.String(length=20), server_default='upload', nullable=False),
    sa.Column('secure_url', sa.Text(), nullable=False),
    sa.Column('original_filename', sa.String(length=255), nullable=True),
    sa.Column('mime_type', sa.String(length=100), nullable=False),
    sa.Column('size_bytes', sa.BigInteger(), nullable=False),
    sa.Column('sha256', sa.String(length=64), nullable=False),
    sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
    sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
    sa.CheckConstraint("resource_type IN ('image', 'raw')", name=op.f('ck_files_resource_type')),
    sa.CheckConstraint('size_bytes >= 0', name=op.f('ck_files_size_positive')),
    sa.PrimaryKeyConstraint('id', name=op.f('pk_files'))
    )
    op.create_index(op.f('ix_files_organisation_id'), 'files', ['organisation_id'], unique=False)
    op.create_index('uq_files_cloudinary_asset', 'files', ['provider', 'resource_type', 'delivery_type', 'public_id'], unique=True)
    op.create_table('organisations',
    sa.Column('id', sa.BigInteger(), sa.Identity(always=False), nullable=False),
    sa.Column('name', sa.String(length=150), nullable=False),
    sa.Column('code', sa.String(length=20), nullable=False),
    sa.Column('status', postgresql.ENUM('active', 'disabled', name='organisation_status', create_type=False), server_default='active', nullable=False),
    sa.Column('currency', sa.String(length=3), server_default='EUR', nullable=False),
    sa.Column('commission_label', sa.String(length=60), server_default='Commission', nullable=False),
    sa.Column('commission_head_label', sa.String(length=60), server_default='Responsable', nullable=False),
    sa.Column('validator_label', sa.String(length=60), server_default='Secrétariat général', nullable=False),
    sa.Column('logo_file_id', sa.BigInteger(), nullable=True),
    sa.Column('created_by_id', sa.BigInteger(), nullable=True),
    sa.Column('onboarding_completed_at', sa.DateTime(timezone=True), nullable=True),
    sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
    sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
    sa.Column('deleted_at', sa.DateTime(timezone=True), nullable=True),
    sa.CheckConstraint("code ~ '^[A-Z0-9]{2,20}$'", name=op.f('ck_organisations_code_format')),
    sa.CheckConstraint("currency ~ '^[A-Z]{3}$'", name=op.f('ck_organisations_currency_format')),
    sa.PrimaryKeyConstraint('id', name=op.f('pk_organisations'))
    )
    op.create_index('uq_organisations_code', 'organisations', ['code'], unique=True, postgresql_where=sa.text('deleted_at IS NULL'))
    op.create_table('mandates',
    sa.Column('id', sa.BigInteger(), sa.Identity(always=False), nullable=False),
    sa.Column('organisation_id', sa.BigInteger(), nullable=False),
    sa.Column('name', sa.String(length=50), nullable=False),
    sa.Column('start_date', sa.Date(), nullable=False),
    sa.Column('end_date', sa.Date(), nullable=False),
    sa.Column('is_active', sa.Boolean(), server_default=sa.text('false'), nullable=False),
    sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
    sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
    sa.CheckConstraint('end_date > start_date', name=op.f('ck_mandates_dates_order')),
    sa.CheckConstraint("name ~ '[A-Za-z0-9]'", name=op.f('ck_mandates_name_has_alnum')),
    sa.ForeignKeyConstraint(['organisation_id'], ['organisations.id'], name=op.f('fk_mandates_organisation_id_organisations')),
    sa.PrimaryKeyConstraint('id', name=op.f('pk_mandates')),
    sa.UniqueConstraint('organisation_id', 'name', name=op.f('uq_mandates_organisation_id_name'))
    )
    op.create_index('uq_mandates_one_active', 'mandates', ['organisation_id'], unique=True, postgresql_where=sa.text('is_active'))
    op.create_table('meeting_types',
    sa.Column('id', sa.BigInteger(), sa.Identity(always=False), nullable=False),
    sa.Column('organisation_id', sa.BigInteger(), nullable=False),
    sa.Column('name', sa.String(length=120), nullable=False),
    sa.Column('position', sa.SmallInteger(), server_default=sa.text('0'), nullable=False),
    sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
    sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
    sa.ForeignKeyConstraint(['organisation_id'], ['organisations.id'], name=op.f('fk_meeting_types_organisation_id_organisations')),
    sa.PrimaryKeyConstraint('id', name=op.f('pk_meeting_types')),
    sa.UniqueConstraint('organisation_id', 'name', name=op.f('uq_meeting_types_organisation_id_name'))
    )
    op.create_table('users',
    sa.Column('id', sa.BigInteger(), sa.Identity(always=False), nullable=False),
    sa.Column('organisation_id', sa.BigInteger(), nullable=True),
    sa.Column('email', postgresql.CITEXT(), nullable=False),
    sa.Column('first_name', sa.String(length=100), nullable=True),
    sa.Column('last_name', sa.String(length=100), nullable=True),
    sa.Column('password_hash', sa.String(length=255), nullable=True),
    sa.Column('status', postgresql.ENUM('invited', 'active', 'disabled', name='account_status', create_type=False), server_default='invited', nullable=False),
    sa.Column('is_super_admin', sa.Boolean(), server_default=sa.text('false'), nullable=False),
    sa.Column('is_org_admin', sa.Boolean(), server_default=sa.text('false'), nullable=False),
    sa.Column('invited_by_id', sa.BigInteger(), nullable=True),
    sa.Column('activated_at', sa.DateTime(timezone=True), nullable=True),
    sa.Column('last_login_at', sa.DateTime(timezone=True), nullable=True),
    sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
    sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
    sa.Column('deleted_at', sa.DateTime(timezone=True), nullable=True),
    sa.CheckConstraint("status = 'invited' OR password_hash IS NOT NULL", name=op.f('ck_users_password_when_active')),
    sa.CheckConstraint('is_super_admin = (organisation_id IS NULL)', name=op.f('ck_users_super_admin_outside_org')),
    sa.ForeignKeyConstraint(['invited_by_id'], ['users.id'], name=op.f('fk_users_invited_by_id_users')),
    sa.ForeignKeyConstraint(['organisation_id'], ['organisations.id'], name=op.f('fk_users_organisation_id_organisations')),
    sa.PrimaryKeyConstraint('id', name=op.f('pk_users'))
    )
    op.create_index(op.f('ix_users_organisation_id'), 'users', ['organisation_id'], unique=False)
    op.create_index('uq_users_email', 'users', ['email'], unique=True, postgresql_where=sa.text('deleted_at IS NULL'))
    op.create_table('audit_logs',
    sa.Column('id', sa.BigInteger(), sa.Identity(always=False), nullable=False),
    sa.Column('organisation_id', sa.BigInteger(), nullable=True),
    sa.Column('actor_id', sa.BigInteger(), nullable=True),
    sa.Column('action', sa.String(length=60), nullable=False),
    sa.Column('target_type', sa.String(length=40), nullable=True),
    sa.Column('target_id', sa.BigInteger(), nullable=True),
    sa.Column('data', postgresql.JSONB(astext_type=sa.Text()), nullable=True),
    sa.Column('ip_address', postgresql.INET(), nullable=True),
    sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
    sa.ForeignKeyConstraint(['actor_id'], ['users.id'], name=op.f('fk_audit_logs_actor_id_users')),
    sa.ForeignKeyConstraint(['organisation_id'], ['organisations.id'], name=op.f('fk_audit_logs_organisation_id_organisations')),
    sa.PrimaryKeyConstraint('id', name=op.f('pk_audit_logs'))
    )
    op.create_index(op.f('ix_audit_logs_created_at'), 'audit_logs', ['created_at'], unique=False)
    op.create_index(op.f('ix_audit_logs_organisation_id'), 'audit_logs', ['organisation_id'], unique=False)
    op.create_table('commissions',
    sa.Column('id', sa.BigInteger(), sa.Identity(always=False), nullable=False),
    sa.Column('mandate_id', sa.BigInteger(), nullable=False),
    sa.Column('name', sa.String(length=100), nullable=False),
    sa.Column('position', sa.SmallInteger(), server_default=sa.text('0'), nullable=False),
    sa.Column('officer_id', sa.BigInteger(), nullable=True),
    sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
    sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
    sa.ForeignKeyConstraint(['mandate_id'], ['mandates.id'], name=op.f('fk_commissions_mandate_id_mandates'), ondelete='CASCADE'),
    sa.ForeignKeyConstraint(['officer_id'], ['users.id'], name=op.f('fk_commissions_officer_id_users'), ondelete='SET NULL'),
    sa.PrimaryKeyConstraint('id', name=op.f('pk_commissions')),
    sa.UniqueConstraint('mandate_id', 'name', name=op.f('uq_commissions_mandate_id_name'))
    )
    op.create_index(op.f('ix_commissions_mandate_id'), 'commissions', ['mandate_id'], unique=False)
    op.create_index(op.f('ix_commissions_officer_id'), 'commissions', ['officer_id'], unique=False)
    op.create_table('document_templates',
    sa.Column('id', sa.BigInteger(), sa.Identity(always=False), nullable=False),
    sa.Column('organisation_id', sa.BigInteger(), nullable=False),
    sa.Column('document_type', postgresql.ENUM('DPJ', 'RMC', 'RPJ', 'PRO', name='document_type', create_type=False), nullable=False),
    sa.Column('version', sa.Integer(), nullable=False),
    sa.Column('title', sa.String(length=150), nullable=False),
    sa.Column('file_id', sa.BigInteger(), nullable=False),
    sa.Column('is_active', sa.Boolean(), server_default=sa.text('false'), nullable=False),
    sa.Column('created_by_id', sa.BigInteger(), nullable=True),
    sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
    sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
    sa.ForeignKeyConstraint(['created_by_id'], ['users.id'], name=op.f('fk_document_templates_created_by_id_users')),
    sa.ForeignKeyConstraint(['file_id'], ['files.id'], name=op.f('fk_document_templates_file_id_files')),
    sa.ForeignKeyConstraint(['organisation_id'], ['organisations.id'], name=op.f('fk_document_templates_organisation_id_organisations')),
    sa.PrimaryKeyConstraint('id', name=op.f('pk_document_templates')),
    sa.UniqueConstraint('organisation_id', 'document_type', 'version', name=op.f('uq_document_templates_organisation_id_document_type_version'))
    )
    op.create_index('uq_document_templates_one_active', 'document_templates', ['organisation_id', 'document_type'], unique=True, postgresql_where=sa.text('is_active'))
    op.create_table('project_lead_assignments',
    sa.Column('id', sa.BigInteger(), sa.Identity(always=False), nullable=False),
    sa.Column('mandate_id', sa.BigInteger(), nullable=False),
    sa.Column('user_id', sa.BigInteger(), nullable=False),
    sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
    sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
    sa.ForeignKeyConstraint(['mandate_id'], ['mandates.id'], name=op.f('fk_project_lead_assignments_mandate_id_mandates'), ondelete='CASCADE'),
    sa.ForeignKeyConstraint(['user_id'], ['users.id'], name=op.f('fk_project_lead_assignments_user_id_users')),
    sa.PrimaryKeyConstraint('id', name=op.f('pk_project_lead_assignments')),
    sa.UniqueConstraint('mandate_id', 'user_id', name=op.f('uq_project_lead_assignments_mandate_id_user_id'))
    )
    op.create_index(op.f('ix_project_lead_assignments_user_id'), 'project_lead_assignments', ['user_id'], unique=False)
    op.create_table('reference_counters',
    sa.Column('mandate_id', sa.BigInteger(), nullable=False),
    sa.Column('document_type', postgresql.ENUM('DPJ', 'RMC', 'RPJ', 'PRO', name='document_type', create_type=False), nullable=False),
    sa.Column('year', sa.SmallInteger(), nullable=False),
    sa.Column('last_number', sa.Integer(), server_default=sa.text('0'), nullable=False),
    sa.ForeignKeyConstraint(['mandate_id'], ['mandates.id'], name=op.f('fk_reference_counters_mandate_id_mandates'), ondelete='CASCADE'),
    sa.PrimaryKeyConstraint('mandate_id', 'document_type', 'year', name=op.f('pk_reference_counters'))
    )
    op.create_table('sessions',
    sa.Column('id', sa.String(length=64), nullable=False),
    sa.Column('user_id', sa.BigInteger(), nullable=False),
    sa.Column('csrf_token', sa.String(length=64), nullable=False),
    sa.Column('ip_address', postgresql.INET(), nullable=True),
    sa.Column('user_agent', sa.String(length=255), nullable=True),
    sa.Column('expires_at', sa.DateTime(timezone=True), nullable=False),
    sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
    sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
    sa.ForeignKeyConstraint(['user_id'], ['users.id'], name=op.f('fk_sessions_user_id_users'), ondelete='CASCADE'),
    sa.PrimaryKeyConstraint('id', name=op.f('pk_sessions'))
    )
    op.create_index(op.f('ix_sessions_expires_at'), 'sessions', ['expires_at'], unique=False)
    op.create_index(op.f('ix_sessions_user_id'), 'sessions', ['user_id'], unique=False)
    op.create_table('user_tokens',
    sa.Column('id', sa.BigInteger(), sa.Identity(always=False), nullable=False),
    sa.Column('user_id', sa.BigInteger(), nullable=False),
    sa.Column('purpose', postgresql.ENUM('activation', 'password_reset', name='token_purpose', create_type=False), nullable=False),
    sa.Column('token_hash', sa.String(length=64), nullable=False),
    sa.Column('expires_at', sa.DateTime(timezone=True), nullable=False),
    sa.Column('used_at', sa.DateTime(timezone=True), nullable=True),
    sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
    sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
    sa.ForeignKeyConstraint(['user_id'], ['users.id'], name=op.f('fk_user_tokens_user_id_users'), ondelete='CASCADE'),
    sa.PrimaryKeyConstraint('id', name=op.f('pk_user_tokens')),
    sa.UniqueConstraint('token_hash', name=op.f('uq_user_tokens_token_hash'))
    )
    op.create_index(op.f('ix_user_tokens_user_id'), 'user_tokens', ['user_id'], unique=False)
    op.create_table('documents',
    sa.Column('id', sa.BigInteger(), sa.Identity(always=False), nullable=False),
    sa.Column('organisation_id', sa.BigInteger(), nullable=False),
    sa.Column('mandate_id', sa.BigInteger(), nullable=False),
    sa.Column('author_id', sa.BigInteger(), nullable=False),
    sa.Column('document_type', postgresql.ENUM('DPJ', 'RMC', 'RPJ', 'PRO', name='document_type', create_type=False), nullable=False),
    sa.Column('title', sa.String(length=200), nullable=False),
    sa.Column('status', postgresql.ENUM('draft', 'ready', 'submitted', 'to_correct', 'archived', name='document_status', create_type=False), server_default='draft', nullable=False),
    sa.Column('current_version', sa.Integer(), server_default=sa.text('1'), nullable=False),
    sa.Column('reference', sa.String(length=60), nullable=True),
    sa.Column('commission_id', sa.BigInteger(), nullable=True),
    sa.Column('project_id', sa.BigInteger(), nullable=True),
    sa.Column('planned_date', sa.Date(), nullable=True),
    sa.Column('period_month', sa.Date(), nullable=True),
    sa.Column('period_label', sa.String(length=100), nullable=True),
    sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
    sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
    sa.CheckConstraint("document_type <> 'PRO'", name=op.f('ck_documents_not_proxy')),
    sa.CheckConstraint("document_type <> 'RMC' OR (commission_id IS NOT NULL AND period_month IS NOT NULL)", name=op.f('ck_documents_rmc_context')),
    sa.CheckConstraint("document_type <> 'RPJ' OR project_id IS NOT NULL", name=op.f('ck_documents_rpj_project')),
    sa.CheckConstraint('period_month IS NULL OR EXTRACT(DAY FROM period_month) = 1', name=op.f('ck_documents_period_month_first_day')),
    sa.ForeignKeyConstraint(['author_id'], ['users.id'], name=op.f('fk_documents_author_id_users')),
    sa.ForeignKeyConstraint(['commission_id'], ['commissions.id'], name=op.f('fk_documents_commission_id_commissions')),
    sa.ForeignKeyConstraint(['mandate_id'], ['mandates.id'], name=op.f('fk_documents_mandate_id_mandates')),
    sa.ForeignKeyConstraint(['organisation_id'], ['organisations.id'], name=op.f('fk_documents_organisation_id_organisations')),
    sa.ForeignKeyConstraint(['project_id'], ['documents.id'], name=op.f('fk_documents_project_id_documents')),
    sa.PrimaryKeyConstraint('id', name=op.f('pk_documents')),
    sa.UniqueConstraint('reference', name=op.f('uq_documents_reference'))
    )
    op.create_index(op.f('ix_documents_commission_id'), 'documents', ['commission_id'], unique=False)
    op.create_index(op.f('ix_documents_mandate_id'), 'documents', ['mandate_id'], unique=False)
    op.create_index('ix_documents_organisation_status', 'documents', ['organisation_id', 'status'], unique=False)
    op.create_index(op.f('ix_documents_project_id'), 'documents', ['project_id'], unique=False)
    op.create_index('uq_documents_rmc_per_month', 'documents', ['commission_id', 'period_month'], unique=True, postgresql_where=sa.text("document_type = 'RMC'"))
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
    op.create_table('document_versions',
    sa.Column('id', sa.BigInteger(), sa.Identity(always=False), nullable=False),
    sa.Column('document_id', sa.BigInteger(), nullable=False),
    sa.Column('version', sa.Integer(), nullable=False),
    sa.Column('template_id', sa.BigInteger(), nullable=False),
    sa.Column('status', postgresql.ENUM('draft', 'ready', 'submitted', 'to_correct', 'archived', name='document_status', create_type=False), server_default='draft', nullable=False),
    sa.Column('draft_validated_at', sa.DateTime(timezone=True), nullable=True),
    sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
    sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
    sa.ForeignKeyConstraint(['document_id'], ['documents.id'], name=op.f('fk_document_versions_document_id_documents'), ondelete='CASCADE'),
    sa.ForeignKeyConstraint(['template_id'], ['document_templates.id'], name=op.f('fk_document_versions_template_id_document_templates')),
    sa.PrimaryKeyConstraint('id', name=op.f('pk_document_versions')),
    sa.UniqueConstraint('document_id', 'version', name=op.f('uq_document_versions_document_id_version'))
    )
    op.create_index('ix_document_versions_submitted', 'document_versions', ['status'], unique=False, postgresql_where=sa.text("status = 'submitted'"))
    op.create_index(op.f('ix_document_versions_template_id'), 'document_versions', ['template_id'], unique=False)
    op.create_table('document_answers',
    sa.Column('id', sa.BigInteger(), sa.Identity(always=False), nullable=False),
    sa.Column('version_id', sa.BigInteger(), nullable=False),
    sa.Column('question_id', sa.BigInteger(), nullable=False),
    sa.Column('value', sa.Text(), nullable=True),
    sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
    sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
    sa.ForeignKeyConstraint(['question_id'], ['template_questions.id'], name=op.f('fk_document_answers_question_id_template_questions')),
    sa.ForeignKeyConstraint(['version_id'], ['document_versions.id'], name=op.f('fk_document_answers_version_id_document_versions'), ondelete='CASCADE'),
    sa.PrimaryKeyConstraint('id', name=op.f('pk_document_answers')),
    sa.UniqueConstraint('version_id', 'question_id', name=op.f('uq_document_answers_version_id_question_id'))
    )
    op.create_index(op.f('ix_document_answers_question_id'), 'document_answers', ['question_id'], unique=False)
    op.create_table('document_sections',
    sa.Column('id', sa.BigInteger(), sa.Identity(always=False), nullable=False),
    sa.Column('version_id', sa.BigInteger(), nullable=False),
    sa.Column('position', sa.SmallInteger(), nullable=False),
    sa.Column('title', sa.String(length=150), nullable=False),
    sa.Column('body', sa.Text(), server_default='', nullable=False),
    sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
    sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
    sa.ForeignKeyConstraint(['version_id'], ['document_versions.id'], name=op.f('fk_document_sections_version_id_document_versions'), ondelete='CASCADE'),
    sa.PrimaryKeyConstraint('id', name=op.f('pk_document_sections')),
    sa.UniqueConstraint('version_id', 'position', name=op.f('uq_document_sections_version_id_position'))
    )
    op.create_table('reviews',
    sa.Column('id', sa.BigInteger(), sa.Identity(always=False), nullable=False),
    sa.Column('version_id', sa.BigInteger(), nullable=False),
    sa.Column('reviewer_id', sa.BigInteger(), nullable=False),
    sa.Column('decision', postgresql.ENUM('archived', 'correction_requested', name='review_decision', create_type=False), nullable=False),
    sa.Column('reason', sa.Text(), nullable=True),
    sa.Column('decided_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
    sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
    sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
    sa.CheckConstraint("decision <> 'correction_requested' OR reason IS NOT NULL", name=op.f('ck_reviews_reason_required')),
    sa.ForeignKeyConstraint(['reviewer_id'], ['users.id'], name=op.f('fk_reviews_reviewer_id_users')),
    sa.ForeignKeyConstraint(['version_id'], ['document_versions.id'], name=op.f('fk_reviews_version_id_document_versions'), ondelete='RESTRICT'),
    sa.PrimaryKeyConstraint('id', name=op.f('pk_reviews')),
    sa.UniqueConstraint('version_id', name=op.f('uq_reviews_version_id'))
    )
    op.create_table('signatures',
    sa.Column('id', sa.BigInteger(), sa.Identity(always=False), nullable=False),
    sa.Column('version_id', sa.BigInteger(), nullable=False),
    sa.Column('signer_id', sa.BigInteger(), nullable=False),
    sa.Column('signer_name', sa.String(length=200), nullable=False),
    sa.Column('signer_role', sa.String(length=150), nullable=False),
    sa.Column('signature_image_file_id', sa.BigInteger(), nullable=False),
    sa.Column('message', sa.Text(), nullable=True),
    sa.Column('verification_code', sa.String(length=9), nullable=False),
    sa.Column('document_file_id', sa.BigInteger(), nullable=False),
    sa.Column('file_sha256', sa.String(length=64), nullable=False),
    sa.Column('signed_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
    sa.Column('ip_address', postgresql.INET(), nullable=True),
    sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
    sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
    sa.CheckConstraint("verification_code ~ '^[A-Z0-9]{4}-[A-Z0-9]{4}$'", name=op.f('ck_signatures_code_format')),
    sa.ForeignKeyConstraint(['document_file_id'], ['files.id'], name=op.f('fk_signatures_document_file_id_files')),
    sa.ForeignKeyConstraint(['signature_image_file_id'], ['files.id'], name=op.f('fk_signatures_signature_image_file_id_files')),
    sa.ForeignKeyConstraint(['signer_id'], ['users.id'], name=op.f('fk_signatures_signer_id_users')),
    sa.ForeignKeyConstraint(['version_id'], ['document_versions.id'], name=op.f('fk_signatures_version_id_document_versions'), ondelete='RESTRICT'),
    sa.PrimaryKeyConstraint('id', name=op.f('pk_signatures')),
    sa.UniqueConstraint('verification_code', name=op.f('uq_signatures_verification_code')),
    sa.UniqueConstraint('version_id', name=op.f('uq_signatures_version_id'))
    )
    op.create_index(op.f('ix_signatures_file_sha256'), 'signatures', ['file_sha256'], unique=False)
    op.create_index(op.f('ix_signatures_signer_id'), 'signatures', ['signer_id'], unique=False)
    # Liste « Mes documents » : par auteur, du plus récent au plus ancien.
    op.create_index('ix_documents_author_updated', 'documents', ['author_id', sa.text('updated_at DESC')], unique=False)

    # Clés étrangères circulaires (organisations <-> users <-> files), posées une fois les tables créées.
    op.create_foreign_key(op.f('fk_files_organisation_id_organisations'), 'files', 'organisations', ['organisation_id'], ['id'])
    op.create_foreign_key(op.f('fk_files_uploaded_by_id_users'), 'files', 'users', ['uploaded_by_id'], ['id'])
    op.create_foreign_key(op.f('fk_organisations_created_by_id_users'), 'organisations', 'users', ['created_by_id'], ['id'])
    op.create_foreign_key(op.f('fk_organisations_logo_file_id_files'), 'organisations', 'files', ['logo_file_id'], ['id'], ondelete='SET NULL')


def downgrade() -> None:
    """Supprime tout le schéma NEXUS (l'extension citext est conservée)."""
    op.drop_constraint(op.f('fk_files_organisation_id_organisations'), 'files', type_='foreignkey')
    op.drop_constraint(op.f('fk_files_uploaded_by_id_users'), 'files', type_='foreignkey')
    op.drop_constraint(op.f('fk_organisations_created_by_id_users'), 'organisations', type_='foreignkey')
    op.drop_constraint(op.f('fk_organisations_logo_file_id_files'), 'organisations', type_='foreignkey')
    op.drop_index('ix_documents_author_updated', table_name='documents')
    op.drop_index(op.f('ix_signatures_signer_id'), table_name='signatures')
    op.drop_index(op.f('ix_signatures_file_sha256'), table_name='signatures')
    op.drop_table('signatures')
    op.drop_table('reviews')
    op.drop_table('document_sections')
    op.drop_index(op.f('ix_document_answers_question_id'), table_name='document_answers')
    op.drop_table('document_answers')
    op.drop_index(op.f('ix_document_versions_template_id'), table_name='document_versions')
    op.drop_index('ix_document_versions_submitted', table_name='document_versions', postgresql_where=sa.text("status = 'submitted'"))
    op.drop_table('document_versions')
    op.drop_table('template_questions')
    op.drop_index('uq_documents_rmc_per_month', table_name='documents', postgresql_where=sa.text("document_type = 'RMC'"))
    op.drop_index(op.f('ix_documents_project_id'), table_name='documents')
    op.drop_index('ix_documents_organisation_status', table_name='documents')
    op.drop_index(op.f('ix_documents_mandate_id'), table_name='documents')
    op.drop_index(op.f('ix_documents_commission_id'), table_name='documents')
    op.drop_table('documents')
    op.drop_index(op.f('ix_user_tokens_user_id'), table_name='user_tokens')
    op.drop_table('user_tokens')
    op.drop_index(op.f('ix_sessions_user_id'), table_name='sessions')
    op.drop_index(op.f('ix_sessions_expires_at'), table_name='sessions')
    op.drop_table('sessions')
    op.drop_table('reference_counters')
    op.drop_index(op.f('ix_project_lead_assignments_user_id'), table_name='project_lead_assignments')
    op.drop_table('project_lead_assignments')
    op.drop_index('uq_document_templates_one_active', table_name='document_templates', postgresql_where=sa.text('is_active'))
    op.drop_table('document_templates')
    op.drop_index(op.f('ix_commissions_officer_id'), table_name='commissions')
    op.drop_index(op.f('ix_commissions_mandate_id'), table_name='commissions')
    op.drop_table('commissions')
    op.drop_index(op.f('ix_audit_logs_organisation_id'), table_name='audit_logs')
    op.drop_index(op.f('ix_audit_logs_created_at'), table_name='audit_logs')
    op.drop_table('audit_logs')
    op.drop_index('uq_users_email', table_name='users', postgresql_where=sa.text('deleted_at IS NULL'))
    op.drop_index(op.f('ix_users_organisation_id'), table_name='users')
    op.drop_table('users')
    op.drop_table('meeting_types')
    op.drop_index('uq_mandates_one_active', table_name='mandates', postgresql_where=sa.text('is_active'))
    op.drop_table('mandates')
    op.drop_index('uq_organisations_code', table_name='organisations', postgresql_where=sa.text('deleted_at IS NULL'))
    op.drop_table('organisations')
    op.drop_index('uq_files_cloudinary_asset', table_name='files')
    op.drop_index(op.f('ix_files_organisation_id'), table_name='files')
    op.drop_table('files')

    bind = op.get_bind()
    for enum in reversed(ENUMS):
        enum.drop(bind, checkfirst=False)
