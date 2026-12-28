"""Documents : liste, détail, création, questionnaire, brouillon et signature."""

import base64
import binascii
from datetime import date, datetime
from typing import Annotated

from pydantic import Field, StringConstraints, field_validator

from app.models.document import Document, DocumentVersion, Review, Signature
from app.models.enums import AnswerType, DocumentStatus, DocumentType, ReviewDecision
from app.models.mandate import Commission, Mandate
from app.models.template import DocumentTemplate, TemplateQuestion
from app.views.base import View, text

Month = Annotated[str, StringConstraints(strip_whitespace=True, pattern=r"^\d{4}-(0[1-9]|1[0-2])$")]


def month_of(value: date | None) -> str | None:
    return value.strftime("%Y-%m") if value else None


class DocumentSummary(View):
    """Ligne de « Mes documents »."""

    id: int
    type: DocumentType
    title: str
    version: int
    status: DocumentStatus
    reference: str | None
    updated_at: datetime

    @classmethod
    def of(cls, document: Document) -> "DocumentSummary":
        return cls(
            id=document.id,
            type=document.document_type,
            title=document.title,
            version=document.current_version,
            status=document.status,
            reference=document.reference,
            updated_at=document.updated_at,
        )


class NamedRef(View):
    id: int
    name: str


class ProjectRef(View):
    id: int
    title: str


class TemplateRef(View):
    id: int
    document_type: DocumentType
    version: int
    title: str

    @classmethod
    def of(cls, template: DocumentTemplate) -> "TemplateRef":
        return cls.model_validate(template)


class QuestionAnswer(View):
    key: str
    section: str
    label: str
    answer_type: AnswerType
    required: bool
    # null : pas encore de réponse.
    value: str | None


class SectionView(View):
    position: int
    # Verrouillé : il replace la partie dans le modèle Word.
    title: str
    body: str
    # L'auteur a corrigé cette partie : une nouvelle rédaction ne la réécrit pas.
    edited: bool


class SignatureView(View):
    """Reçu d'une version signée : copies figées au moment de la signature."""

    signer_name: str
    signer_role: str
    signed_at: datetime
    reference: str
    verification_code: str
    # Empreinte SHA-256 du Word signé.
    sha256: str
    # « Message au secrétariat ».
    message: str | None

    @classmethod
    def of(cls, signature: Signature, reference: str) -> "SignatureView":
        return cls(
            signer_name=signature.signer_name,
            signer_role=signature.signer_role,
            signed_at=signature.signed_at,
            reference=reference,
            verification_code=signature.verification_code,
            sha256=signature.file_sha256,
            message=signature.message,
        )


class ReviewView(View):
    decision: ReviewDecision
    # Motif, pour une correction demandée.
    reason: str | None
    decided_at: datetime

    @classmethod
    def of(cls, review: Review | None) -> "ReviewView | None":
        return cls.model_validate(review) if review else None


class VersionView(View):
    version: int
    status: DocumentStatus
    template_version: int
    created_at: datetime
    draft_validated_at: datetime | None
    # Version signée : date et code de vérification. Son Word se télécharge.
    signed_at: datetime | None
    verification_code: str | None
    review: ReviewView | None


class DocumentDetail(View):
    id: int
    type: DocumentType
    title: str
    status: DocumentStatus
    version: int
    reference: str | None
    created_at: datetime
    updated_at: datetime
    mandate: NamedRef
    commission: NamedRef | None
    project: ProjectRef | None
    planned_date: date | None
    # « 2026-11 » (RMC).
    period_month: str | None
    period_label: str | None
    # Modèle figé pour la version en cours.
    template: TemplateRef
    questions: list[QuestionAnswer]
    # Vide tant que le brouillon n'a pas été rédigé.
    sections: list[SectionView]
    draft_validated_at: datetime | None
    # Version en cours signée : son reçu, et la décision du SG une fois prise.
    signature: SignatureView | None
    review: ReviewView | None
    versions: list[VersionView]
    # Brouillon jamais signé : l'auteur peut le supprimer.
    can_delete: bool
    # Version en cours renvoyée en correction ou archivée (D7) : l'auteur peut créer la suivante.
    can_create_version: bool

    @classmethod
    def of(
        cls,
        document: Document,
        *,
        version: DocumentVersion,
        template: DocumentTemplate,
        questions: list[TemplateQuestion],
        templates: dict[int, DocumentTemplate],
        mandate: Mandate,
        commission: Commission | None,
        project: Document | None,
        can_delete: bool,
    ) -> "DocumentDetail":
        answers = {answer.question_id: answer.value for answer in version.answers}
        return cls(
            id=document.id,
            type=document.document_type,
            title=document.title,
            status=document.status,
            version=document.current_version,
            reference=document.reference,
            created_at=document.created_at,
            updated_at=document.updated_at,
            mandate=NamedRef(id=mandate.id, name=mandate.name),
            commission=NamedRef(id=commission.id, name=commission.name) if commission else None,
            project=ProjectRef(id=project.id, title=project.title) if project else None,
            planned_date=document.planned_date,
            period_month=month_of(document.period_month),
            period_label=document.period_label,
            template=TemplateRef.of(template),
            questions=[
                QuestionAnswer(
                    key=question.key,
                    section=question.section,
                    label=question.label,
                    answer_type=question.answer_type,
                    required=question.required,
                    value=answers.get(question.id),
                )
                for question in questions
            ],
            sections=[
                SectionView(
                    position=section.position,
                    title=section.title,
                    body=section.body,
                    edited=section.generated_body is not None and section.body != section.generated_body,
                )
                for section in version.sections
            ],
            draft_validated_at=version.draft_validated_at,
            signature=SignatureView.of(version.signature, document.reference or "")
            if version.signature
            else None,
            review=ReviewView.of(version.review),
            versions=[
                VersionView(
                    version=item.version,
                    status=item.status,
                    template_version=templates[item.template_id].version,
                    created_at=item.created_at,
                    draft_validated_at=item.draft_validated_at,
                    signed_at=item.signature.signed_at if item.signature else None,
                    verification_code=item.signature.verification_code if item.signature else None,
                    review=ReviewView.of(item.review),
                )
                for item in document.versions
            ],
            can_delete=can_delete,
            can_create_version=version.status in (DocumentStatus.TO_CORRECT, DocumentStatus.ARCHIVED),
        )


class DocumentInput(View):
    """Contexte du document : les champs utiles dépendent du type."""

    type: DocumentType
    # DPJ : nom du projet. RMC et RPJ : titre calculé.
    title: text(200) | None = None
    commission_id: int | None = Field(default=None, ge=1, le=2**63 - 1)
    planned_date: date | None = None
    period_month: Month | None = None
    project_id: int | None = Field(default=None, ge=1, le=2**63 - 1)
    period_label: text(100) | None = None

    def month(self) -> date | None:
        if self.period_month is None:
            return None
        year, month = self.period_month.split("-")
        return date(int(year), int(month), 1)


class AnswerInput(View):
    key: Annotated[str, StringConstraints(max_length=60)]
    # null ou vide : efface la réponse. Longueur contrôlée selon le type de la question.
    value: Annotated[str, StringConstraints(max_length=12_000)] | None = None


class AnswersInput(View):
    answers: list[AnswerInput] = Field(max_length=100)


class SectionInput(View):
    position: int = Field(ge=0, le=1000)
    body: Annotated[str, StringConstraints(max_length=25_000)]

    @field_validator("body")
    @classmethod
    def _normalise(cls, value: str) -> str:
        return value.replace("\r\n", "\n")


class SectionsInput(View):
    sections: list[SectionInput] = Field(min_length=1, max_length=100)


class TemplateSummary(View):
    """Modèle actif d'un type, visible de tous les membres."""

    document_type: DocumentType
    version: int
    title: str


class SignInput(View):
    """Signature de la version prête (`POST /documents/{id}/sign`)."""

    # Tracé : image PNG du canevas, en « data URL » (`data:image/png;base64,…`).
    image: Annotated[str, StringConstraints(max_length=450_000)]
    # Case « Je confirme… » : obligatoire, jamais pré-cochée.
    consent: bool
    message: Annotated[str, StringConstraints(strip_whitespace=True, max_length=1000)] | None = None

    @field_validator("consent")
    @classmethod
    def _consent(cls, value: bool) -> bool:
        if not value:
            raise ValueError("Cochez la case pour confirmer votre signature.")
        return value

    @field_validator("message")
    @classmethod
    def _message(cls, value: str | None) -> str | None:
        if value and "\x00" in value:
            raise ValueError("Ce texte contient un caractère non autorisé.")
        return value.replace("\r\n", "\n") if value else None

    def image_bytes(self) -> bytes:
        prefix = "data:image/png;base64,"
        data = self.image[len(prefix):] if self.image.startswith(prefix) else self.image
        try:
            return base64.b64decode(data, validate=True)
        except (binascii.Error, ValueError):
            return b""
