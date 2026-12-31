"""Documents : liste, détail, création, questionnaire, brouillon et signature."""

import base64
import binascii
from datetime import date, datetime
from typing import Annotated, Any, Literal

from pydantic import Field, StringConstraints, field_validator

from app.models.document import Document, DocumentVersion, Review, Signature
from app.models.drafting import SectionContent
from app.models.enums import DocumentStatus, DocumentType, ReviewDecision
from app.models.general_model import GeneralModel
from app.models.mandate import Commission, Mandate
from app.models.template import DocumentTemplate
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


class ModelRef(View):
    """Version du modèle général figée pour le document."""

    id: int
    document_type: DocumentType
    version: int
    title: str

    @classmethod
    def of(cls, model: GeneralModel) -> "ModelRef":
        return cls.model_validate(model)


AnswerKind = Literal["text_short", "text_long", "number", "date", "time", "table"]


class ColumnView(View):
    code: str
    label: str
    type: Literal["text", "number", "date"]


class QuestionAnswer(View):
    """Une question du modèle général et la réponse de l'auteur."""

    code: str
    text: str
    help: str
    # Titre de la première rubrique alimentée : sert à regrouper les questions.
    section: str
    answer_type: AnswerKind
    required: bool
    min_chars: int
    # Tableau : ses colonnes.
    columns: list[ColumnView]
    # Pré-remplie depuis le document de projet (rapport de projet).
    prefilled: bool
    # null : pas encore de réponse. Tableau : liste de lignes { code_colonne: texte }.
    value: str | list[dict[str, str]] | None

    @classmethod
    def of(cls, question: dict, section_titles: dict[str, str], value: Any) -> "QuestionAnswer":
        return cls(
            code=question["code"],
            text=question["text"],
            help=question["help"],
            section=section_titles.get(question["feeds"][0], "") if question["feeds"] else "",
            answer_type=question["answer_type"],
            required=question["required"],
            min_chars=question["min_chars"],
            columns=[ColumnView(**column) for column in question["columns"]],
            prefilled=question["prefill_from"] is not None,
            value=value,
        )


class TableView(View):
    """Tableau recopié des réponses, après le texte de sa rubrique."""

    columns: list[str]
    # Colonnes de nombres, alignées à droite.
    numeric: list[bool]
    rows: list[list[str]]


class SectionView(View):
    position: int
    # Code de la rubrique dans le modèle (null pour un texte d'avant le lot 8).
    code: str | None
    # Verrouillé : il replace la rubrique dans le gabarit Word.
    title: str
    body: str
    # L'auteur a corrigé cette rubrique : une nouvelle rédaction ne la réécrit pas.
    edited: bool
    # « list » : une puce par ligne.
    style: Literal["normal", "list"]
    tables: list[TableView]

    @classmethod
    def of(cls, content: SectionContent) -> "SectionView":
        return cls(
            position=content.position,
            code=content.code,
            title=content.title,
            body=content.body,
            edited=content.edited,
            style="list" if content.style == "list" else "normal",
            tables=[
                TableView(columns=t["columns"], numeric=t["numeric"], rows=t["rows"]) for t in content.tables
            ],
        )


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
    model_version: int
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
    # Gabarit (Word de sortie) et modèle général figés pour la version en cours.
    template: TemplateRef
    model: ModelRef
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
        model: GeneralModel,
        sections: list[SectionContent],
        templates: dict[int, DocumentTemplate],
        models: dict[int, GeneralModel],
        mandate: Mandate,
        commission: Commission | None,
        project: Document | None,
        can_delete: bool,
    ) -> "DocumentDetail":
        answers = {answer.question_code: answer.value for answer in version.answers}
        titles = {section["code"]: section["title"] for section in model.definition["sections"]}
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
            model=ModelRef.of(model),
            questions=[
                QuestionAnswer.of(question, titles, answers.get(question["code"]))
                for question in model.definition["questions"]
            ],
            sections=[SectionView.of(content) for content in sections],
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
                    model_version=models[item.model_id].version,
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
    code: Annotated[str, StringConstraints(max_length=30)]
    # null ou vide : efface la réponse. Longueur contrôlée selon le type de la question.
    # Tableau : liste de lignes { code_colonne: texte } (50 au plus).
    value: (
        Annotated[str, StringConstraints(max_length=12_000)]
        | Annotated[list[dict[str, Annotated[str, StringConstraints(max_length=600)] | None]], Field(max_length=60)]
        | None
    ) = None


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
    """Gabarit actif d'un type, visible de tous les membres."""

    document_type: DocumentType
    version: int
    title: str
    # Version du modèle général publié pour ce type ; null : le type n'est pas encore utilisable.
    model_version: int | None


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
