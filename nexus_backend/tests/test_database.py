"""Contraintes posées par la migration, seeders et numérotation des références."""

from datetime import date, datetime, UTC

import pytest
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError

from app.models import (
    Base,
    Commission,
    Document,
    DocumentTemplate,
    DocumentVersion,
    GeneralModel,
    Mandate,
    Organisation,
    Signature,
    StoredFile,
    User,
)
from app.models.enums import AccountStatus, DocumentType
from app.models.reference import next_reference_number
from app.seeders.jci_cotonou_etoile_seeder import seed_jci_cotonou_etoile
from app.seeders.platform_seeder import seed_platform


@pytest.fixture
def organisation(db):
    return db.scalars(select(Organisation)).one()


@pytest.fixture
def mandate(db):
    return db.scalars(select(Mandate).where(Mandate.is_active)).one()


def refused(db, row, constraint):
    with pytest.raises(IntegrityError, match=constraint), db.begin_nested():
        db.add(row)
        db.flush()


def test_seeders_can_run_again(db):
    count = lambda: {  # noqa: E731
        t.name: db.scalar(select(func.count()).select_from(t)) for t in Base.metadata.sorted_tables
    }
    before = count()
    seed_jci_cotonou_etoile(db, seed_platform(db, "Autre12345"), "Autre12345")
    assert count() == before
    assert before["commissions"] == 9


def test_one_active_mandate(db, organisation):
    row = Mandate(
        organisation_id=organisation.id,
        name="2027",
        start_date=date(2027, 1, 1),
        end_date=date(2027, 12, 31),
        is_active=True,
    )
    refused(db, row, "uq_mandates_one_active")


def test_account_constraints(db, organisation):
    refused(db, User(email="maya@jci-cotonou-etoile.TEST", organisation_id=organisation.id), "uq_users_email")
    refused(db, User(email="x@x.fr"), "ck_users_super_admin_outside_org")
    active = User(email="x@x.fr", organisation_id=organisation.id, status=AccountStatus.ACTIVE)
    refused(db, active, "ck_users_password_when_active")


def test_email_is_free_again_after_deletion(db, organisation):
    email = "maya@jci-cotonou-etoile.test"
    db.scalars(select(User).where(User.email == email)).one().deleted_at = datetime.now(UTC)
    db.flush()
    db.add(User(email=email, organisation_id=organisation.id))
    db.flush()


def document(db, mandate, document_type, **values):
    return Document(
        organisation_id=mandate.organisation_id,
        mandate_id=mandate.id,
        author_id=db.scalars(select(User.id).where(User.is_org_admin)).one(),
        document_type=document_type,
        title="Test",
        **values,
    )


def test_document_rules(db, mandate):
    commission = db.scalars(select(Commission.id)).first()
    november = {"commission_id": commission, "period_month": date(2026, 11, 1)}
    refused(db, document(db, mandate, DocumentType.PRO), "ck_documents_not_proxy")
    refused(db, document(db, mandate, DocumentType.RMC), "ck_documents_rmc_context")
    refused(db, document(db, mandate, DocumentType.RPJ), "ck_documents_rpj_project")
    db.add(document(db, mandate, DocumentType.RMC, **november))
    db.flush()
    refused(db, document(db, mandate, DocumentType.RMC, **november), "uq_documents_rmc_per_month")


def test_signed_document_cannot_be_deleted(db, mandate):
    def stored(name):
        return StoredFile(
            public_id=name, resource_type="raw", secure_url="https://x", mime_type="x", size_bytes=1, sha256="0" * 64
        )

    word, drawing = stored("word"), stored("trace")
    draft = document(db, mandate, DocumentType.DPJ)
    db.add_all([word, drawing, draft])
    db.flush()
    template = DocumentTemplate(
        organisation_id=mandate.organisation_id,
        document_type=DocumentType.DPJ,
        version=1,
        title="DPJ",
        file_id=word.id,
    )
    db.add(template)
    db.flush()
    model = db.scalars(select(GeneralModel).where(GeneralModel.document_type == DocumentType.DPJ)).first()
    version = DocumentVersion(document_id=draft.id, version=1, template_id=template.id, model_id=model.id)
    db.add(version)
    db.flush()
    db.add(
        Signature(
            version_id=version.id,
            signer_id=draft.author_id,
            signer_name="X",
            signer_role="X",
            signature_image_file_id=drawing.id,
            verification_code="ABCD-1234",
            document_file_id=word.id,
            file_sha256="0" * 64,
        )
    )
    db.flush()
    with pytest.raises(IntegrityError, match="fk_signatures_version_id"), db.begin_nested():
        db.execute(Document.__table__.delete().where(Document.id == draft.id))


def test_reference_numbers(db, mandate):
    number = lambda kind, year: next_reference_number(db, mandate.id, kind, year)  # noqa: E731
    assert [number(DocumentType.DPJ, 2026) for _ in range(3)] == [1, 2, 3]
    assert number(DocumentType.RMC, 2026) == 1
    assert number(DocumentType.DPJ, 2027) == 1
