"""Configuration de l'organisation par son SG : identité, mandats, commissions, modèles, onboarding."""

from datetime import date, datetime
from typing import Annotated, Literal

from pydantic import Field, StringConstraints

from app.models.configuration import Onboarding
from app.models.enums import AnswerType, DocumentType
from app.models.file import StoredFile
from app.models.mandate import Commission, Mandate
from app.models.organisation import Organisation
from app.models.reference import mandate_code
from app.models.template import DocumentTemplate
from app.models.templates import QuestionData
from app.views.base import View, text

# ── Organisation ──


class OrganisationView(View):
    id: int
    name: str
    # Fixé par le Super Admin : repris dans les références, il ne change pas ici.
    code: str
    currency: str
    commission_label: str
    commission_head_label: str
    validator_label: str
    # Adresse à préfixer par l'URL de l'API ; null sans logo.
    logo_url: str | None
    onboarding_completed: bool

    @classmethod
    def of(cls, organisation: Organisation) -> "OrganisationView":
        return cls(
            id=organisation.id,
            name=organisation.name,
            code=organisation.code,
            currency=organisation.currency,
            commission_label=organisation.commission_label,
            commission_head_label=organisation.commission_head_label,
            validator_label=organisation.validator_label,
            logo_url=f"/api/organisation/logo?v={organisation.logo_file_id}"
            if organisation.logo_file_id
            else None,
            onboarding_completed=organisation.onboarding_completed_at is not None,
        )


class IdentityInput(View):
    name: text(150)
    currency: Annotated[
        str, StringConstraints(strip_whitespace=True, to_upper=True, pattern=r"^[A-Za-z]{3}$")
    ]
    commission_label: text(60)
    commission_head_label: text(60)
    validator_label: text(60)


# ── Mandats et commissions ──


class MandateView(View):
    id: int
    name: str
    # Code repris dans les références des documents.
    code: str
    start_date: date
    end_date: date
    is_active: bool
    commission_count: int

    @classmethod
    def of(cls, mandate: Mandate, commission_count: int) -> "MandateView":
        return cls(
            id=mandate.id,
            name=mandate.name,
            code=mandate_code(mandate.name),
            start_date=mandate.start_date,
            end_date=mandate.end_date,
            is_active=mandate.is_active,
            commission_count=commission_count,
        )


class MandateInput(View):
    name: text(50)
    start_date: date
    end_date: date


class CommissionView(View):
    id: int
    name: str


class CommissionInput(View):
    # Absent : nouvelle commission.
    id: int | None = None
    name: text(100)


class CommissionsInput(View):
    commissions: list[CommissionInput] = Field(max_length=60)


class MeetingTypesView(View):
    names: list[str]


class MeetingTypesInput(View):
    names: list[text(120)] = Field(max_length=30)


# ── Modèles Word ──

QuestionKey = Annotated[str, StringConstraints(strip_whitespace=True, pattern=r"^[a-z][a-z0-9_]{0,59}$")]


class QuestionView(View):
    section: str
    key: str
    label: str
    answer_type: AnswerType
    required: bool


class QuestionInput(View):
    section: text(120)
    key: QuestionKey
    label: text(255)
    answer_type: AnswerType
    required: bool = False

    def data(self) -> QuestionData:
        return QuestionData(self.section, self.key, self.label, self.answer_type, self.required)


class TemplateView(View):
    id: int
    document_type: DocumentType
    version: int
    title: str
    file_name: str | None
    created_at: datetime
    questions: list[QuestionView]

    @classmethod
    def of(cls, template: DocumentTemplate, file: StoredFile | None) -> "TemplateView":
        return cls(
            id=template.id,
            document_type=template.document_type,
            version=template.version,
            title=template.title,
            file_name=file.original_filename if file else None,
            created_at=template.created_at,
            questions=[QuestionView.model_validate(question) for question in template.questions],
        )


class TemplateSlot(View):
    """Un type de document et son modèle actif (null s'il n'y en a pas encore)."""

    document_type: DocumentType
    active: TemplateView | None


class TemplateInput(View):
    document_type: DocumentType
    title: text(150)
    # Absent : on garde le fichier de la version active.
    file_id: int | None = None
    # Absent : questions de la version active, sinon questions par défaut du type.
    questions: list[QuestionInput] | None = Field(default=None, max_length=40)


class UploadedFileView(View):
    file_id: int
    file_name: str


# ── Onboarding ──


class OnboardingView(View):
    completed: bool
    step: Literal["identite", "commissions", "modeles"]
    has_active_mandate: bool
    commissions: int
    templates: int
    members: int

    @classmethod
    def of(cls, state: Onboarding) -> "OnboardingView":
        return cls(
            completed=state.completed,
            step=state.step,
            has_active_mandate=state.has_active_mandate,
            commissions=state.commissions,
            templates=state.templates,
            members=state.members,
        )
