"""Documents, du contexte au brouillon validé (lot 5).

Cycle d'une version : `draft` (questionnaire, puis texte rédigé) → `ready` (texte figé).
La signature, la décision du SG et les versions suivantes : `signing.py` et `reviews.py` (lot 6).
"""

import re
from dataclasses import dataclass
from datetime import UTC, date, datetime

from sqlalchemy import exists, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.errors import ApiException, RuleError
from app.models.access import Access, Role
from app.models.configuration import active_mandate
from app.models.document import Document, DocumentAnswer, DocumentSection, DocumentVersion, Signature
from app.models.enums import AnswerType, DocumentStatus, DocumentType
from app.models.mandate import Commission
from app.models.organisation import Organisation
from app.models.template import DocumentTemplate, TemplateQuestion
from app.models.templates import active_templates
from app.models.user import User

# Rôle nécessaire pour créer chaque type (la procuration n'est jamais enregistrée).
REQUIRED_ROLE = {
    DocumentType.DPJ: Role.PROJECT_LEAD,
    DocumentType.RMC: Role.UNIT_HEAD,
    DocumentType.RPJ: Role.PROJECT_LEAD,
}

MONTHS = (
    "janvier", "février", "mars", "avril", "mai", "juin",
    "juillet", "août", "septembre", "octobre", "novembre", "décembre",
)  # fmt: skip

SHORT_LIMIT = 500
LONG_LIMIT = 10_000
SECTION_LIMIT = 20_000


def document_not_found() -> ApiException:
    return ApiException(404, "Ce document n'existe pas.", "document_not_found")


def month_label(month: date) -> str:
    return f"{MONTHS[month.month - 1]} {month.year}"


def touch(document: Document) -> None:
    """La liste « Mes documents » est triée par dernière modification."""
    document.updated_at = datetime.now(UTC)


# ── Lecture ──


def list_documents(
    db: Session, author: User, *, document_type: DocumentType | None = None, search: str = ""
) -> list[Document]:
    """Documents du compte, toutes périodes confondues, le plus récemment modifié en premier."""
    statement = select(Document).where(
        Document.organisation_id == author.organisation_id, Document.author_id == author.id
    )
    if document_type is not None:
        statement = statement.where(Document.document_type == document_type)
    for word in search.split():
        pattern = "%" + word.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_") + "%"
        statement = statement.where(Document.title.ilike(pattern, escape="\\"))
    return list(db.scalars(statement.order_by(Document.updated_at.desc(), Document.id.desc())))


def find_document(db: Session, user: User, document_id: int) -> Document:
    """Un document du compte. Celui d'un autre membre est « introuvable » : le SG lit les versions
    signées par la file « À valider » (`app/models/reviews.py`)."""
    document = db.get(Document, document_id)
    if document is None or document.organisation_id != user.organisation_id or document.author_id != user.id:
        raise document_not_found()
    return document


def current_version(document: Document) -> DocumentVersion:
    return next(v for v in document.versions if v.version == document.current_version)


def is_signed(db: Session, document: Document) -> bool:
    return bool(
        db.scalar(
            select(
                exists().where(
                    Signature.version_id == DocumentVersion.id,
                    DocumentVersion.document_id == document.id,
                )
            )
        )
    )


def projects_of(db: Session, author: User) -> list[Document]:
    """DPJ du compte, proposés comme projet d'un rapport de projet (RPJ)."""
    return list(
        db.scalars(
            select(Document)
            .where(
                Document.organisation_id == author.organisation_id,
                Document.author_id == author.id,
                Document.document_type == DocumentType.DPJ,
            )
            .order_by(Document.updated_at.desc())
        )
    )


# ── Création ──


@dataclass(frozen=True)
class NewDocument:
    document_type: DocumentType
    title: str | None = None
    commission_id: int | None = None
    planned_date: date | None = None
    period_month: date | None = None
    project_id: int | None = None
    period_label: str | None = None


def create_document(
    db: Session, author: User, access: Access, data: NewDocument, *, today: date | None = None
) -> Document:
    """Crée le document et sa version 1 en brouillon, sur le modèle actif du type (figé ensuite)."""
    if data.document_type is DocumentType.PRO:
        raise RuleError("La procuration se génère sans être enregistrée.", "documentType")
    if REQUIRED_ROLE[data.document_type] not in access.roles:
        raise ApiException(403, "Votre rôle ne permet pas de créer ce type de document.", "forbidden")

    organisation = db.get(Organisation, author.organisation_id)
    assert organisation is not None
    if organisation.onboarding_completed_at is None:
        raise ApiException(
            409,
            "La configuration de l'espace n'est pas terminée : le secrétariat doit la finir d'abord.",
            "onboarding_incomplete",
        )
    mandate = active_mandate(db, organisation.id)
    if mandate is None:
        raise ApiException(409, "Aucun mandat n'est actif.", "no_active_mandate")
    template = active_templates(db, organisation.id).get(data.document_type)
    if template is None:
        raise ApiException(
            409,
            "Aucun modèle Word n'est configuré pour ce type de document. Prévenez le secrétariat.",
            "template_missing",
        )

    document = Document(
        organisation_id=organisation.id,
        mandate_id=mandate.id,
        author_id=author.id,
        document_type=data.document_type,
        status=DocumentStatus.DRAFT,
        current_version=1,
    )

    if data.document_type is DocumentType.DPJ:
        if not data.title:
            raise RuleError("Ce champ est obligatoire.", "title")
        document.title = data.title
        document.planned_date = data.planned_date
        if data.commission_id is not None:
            commission = db.get(Commission, data.commission_id)
            if commission is None or commission.mandate_id != mandate.id:
                raise RuleError("Choisissez une commission du mandat actif.", "commissionId")
            document.commission_id = commission.id

    elif data.document_type is DocumentType.RMC:
        commission = next((c for c in access.commissions if c.id == data.commission_id), None)
        if commission is None:
            raise RuleError("Choisissez une des commissions dont vous êtes l'officier.", "commissionId")
        if data.period_month is None:
            raise RuleError("Ce champ est obligatoire.", "periodMonth")
        month = data.period_month.replace(day=1)
        today = today or date.today()
        if month > today.replace(day=1):
            raise RuleError("Ce mois n'a pas encore commencé.", "periodMonth")
        if _report_exists(db, commission.id, month):
            raise _report_conflict(commission, month)
        document.commission_id = commission.id
        document.period_month = month
        document.title = f"{commission.name} · {month_label(month)}"

    else:  # RPJ
        project = db.get(Document, data.project_id) if data.project_id else None
        if (
            project is None
            or project.document_type is not DocumentType.DPJ
            or project.author_id != author.id
        ):
            raise RuleError("Choisissez un de vos documents de projet.", "projectId")
        document.project_id = project.id
        document.period_label = data.period_label
        document.title = f"Bilan · {project.title}"[:200]

    document.versions.append(DocumentVersion(version=1, template_id=template.id, status=DocumentStatus.DRAFT))
    db.add(document)
    try:
        db.flush()
    except IntegrityError as error:  # deux créations simultanées du même rapport mensuel
        db.rollback()
        if data.document_type is DocumentType.RMC:
            raise _report_conflict(commission, month) from error
        raise
    return document


def _report_exists(db: Session, commission_id: int, month: date) -> bool:
    return bool(
        db.scalar(
            select(
                exists().where(
                    Document.document_type == DocumentType.RMC,
                    Document.commission_id == commission_id,
                    Document.period_month == month,
                )
            )
        )
    )


def _report_conflict(commission: Commission, month: date) -> ApiException:
    return ApiException(
        409,
        f"Le rapport de « {commission.name} » pour {month_label(month)} existe déjà.",
        "report_exists",
    )


# ── Questionnaire ──


def questions_of(db: Session, version: DocumentVersion) -> list[TemplateQuestion]:
    return list(
        db.scalars(
            select(TemplateQuestion)
            .where(TemplateQuestion.template_id == version.template_id)
            .order_by(TemplateQuestion.position)
        )
    )


def answers_of(version: DocumentVersion) -> dict[int, str]:
    return {answer.question_id: answer.value for answer in version.answers if answer.value}


_NUMBER = re.compile(r"^-?\d+([.,]\d+)?$")


def _clean_answer(question: TemplateQuestion, raw: str | None, field: str) -> str | None:
    value = (raw or "").strip()
    if not value:
        return None
    if "\x00" in value:
        raise RuleError("Ce texte contient un caractère non autorisé.", field)
    match question.answer_type:
        case AnswerType.SHORT:
            if "\n" in value:
                raise RuleError("Réponse sur une seule ligne.", field)
            if len(value) > SHORT_LIMIT:
                raise RuleError(f"{SHORT_LIMIT} caractères au plus.", field)
        case AnswerType.LONG:
            if len(value) > LONG_LIMIT:
                raise RuleError(f"{LONG_LIMIT} caractères au plus.", field)
        case AnswerType.NUMBER:
            if not _NUMBER.match(re.sub(r"[\s\u00a0\u202f]", "", value)) or len(value) > 40:
                raise RuleError("Saisissez un nombre.", field)
        case AnswerType.DATE:
            try:
                value = date.fromisoformat(value).isoformat()
            except ValueError:
                raise RuleError("Saisissez une date valide.", field) from None
    return value


def check_editable(version: DocumentVersion) -> None:
    if version.status is DocumentStatus.READY:
        raise ApiException(
            409, "Le texte est validé : revenez au brouillon pour le modifier.", "document_locked"
        )
    if version.status is not DocumentStatus.DRAFT:
        raise ApiException(409, "Cette version est signée : elle ne se modifie plus.", "document_locked")


def save_answers(db: Session, document: Document, answers: list[tuple[str, str | None]]) -> None:
    """Enregistre les réponses reçues (les autres ne changent pas). Une réponse vide est effacée."""
    version = current_version(document)
    check_editable(version)
    by_key = {question.key: question for question in questions_of(db, version)}
    stored = {answer.question_id: answer for answer in version.answers}
    for index, (key, raw) in enumerate(answers):
        question = by_key.get(key)
        if question is None:
            raise RuleError("Cette question n'existe pas dans ce modèle.", f"answers.{index}.key")
        value = _clean_answer(question, raw, f"answers.{index}.value")
        answer = stored.get(question.id)
        if answer is None:
            answer = DocumentAnswer(question_id=question.id)
            version.answers.append(answer)
            stored[question.id] = answer
        answer.value = value
    touch(document)


# ── Rédaction du brouillon (décision D6 : assemblage des réponses, sans IA) ──


def roman(number: int) -> str:
    numerals = ((10, "X"), (9, "IX"), (5, "V"), (4, "IV"), (1, "I"))
    result = ""
    for value, letters in ((50, "L"), (40, "XL"), *numerals):
        while number >= value:
            result += letters
            number -= value
    return result


def to_complete(question: TemplateQuestion) -> str:
    return f"[à compléter : {question.label}]"


def _shown(question: TemplateQuestion, value: str) -> str:
    if question.answer_type is AnswerType.DATE:
        day = date.fromisoformat(value)
        return f"{day.day} {MONTHS[day.month - 1]} {day.year}"
    return value


def compose(questions: list[TemplateQuestion], answers: dict[int, str]) -> list[tuple[str, str]]:
    """Une partie par rubrique, dans l'ordre des questions : « I. Rubrique » et les réponses.

    Réponse obligatoire manquante : « [à compléter : question] ». Réponse facultative vide : omise
    (une rubrique dont toutes les questions sont facultatives et sans réponse reste vide).
    """
    sections: dict[str, list[str]] = {}
    for question in questions:
        lines = sections.setdefault(question.section, [])
        value = answers.get(question.id)
        if value:
            lines.append(_shown(question, value))
        elif question.required:
            lines.append(to_complete(question))
    return [
        (f"{roman(index)}. {name}"[:150], "\n".join(lines))
        for index, (name, lines) in enumerate(sections.items(), start=1)
    ]


def write_draft(db: Session, document: Document) -> DocumentVersion:
    """Rédige le texte à partir des réponses.

    Première fois : crée les parties. Ensuite, seules les parties que l'auteur n'a pas corrigées
    sont réécrites ; ses corrections sont gardées telles quelles.
    """
    version = current_version(document)
    check_editable(version)
    composed = compose(questions_of(db, version), answers_of(version))
    existing = {section.position: section for section in version.sections}
    for position, (title, body) in enumerate(composed):
        section = existing.get(position)
        if section is None:
            version.sections.append(
                DocumentSection(position=position, title=title, body=body, generated_body=body)
            )
            continue
        if section.body == section.generated_body:
            section.body = body
        section.generated_body = body
    touch(document)
    return version


def save_sections(document: Document, bodies: list[tuple[int, str]]) -> None:
    """Corrections de l'auteur. Les titres sont verrouillés : seul le corps change."""
    version = current_version(document)
    check_editable(version)
    by_position = {section.position: section for section in version.sections}
    if not by_position:
        raise ApiException(409, "Rédigez d'abord le brouillon.", "draft_missing")
    for index, (position, body) in enumerate(bodies):
        section = by_position.get(position)
        if section is None:
            raise RuleError("Cette partie n'existe pas.", f"sections.{index}.position")
        if "\x00" in body:
            raise RuleError("Ce texte contient un caractère non autorisé.", f"sections.{index}.body")
        if len(body) > SECTION_LIMIT:
            raise RuleError(f"{SECTION_LIMIT} caractères au plus.", f"sections.{index}.body")
        section.body = body.strip("\n")
    touch(document)


# ── Validation du texte, retour au brouillon, suppression ──


def validate_draft(document: Document) -> None:
    version = current_version(document)
    check_editable(version)
    if not version.sections:
        raise ApiException(409, "Rédigez d'abord le brouillon.", "draft_missing")
    version.status = DocumentStatus.READY
    version.draft_validated_at = datetime.now(UTC)
    document.status = DocumentStatus.READY
    touch(document)


def reopen_draft(document: Document) -> bool:
    """Texte validé mais pas encore signé : on le retouche dans la même version."""
    version = current_version(document)
    if version.status is DocumentStatus.DRAFT:
        return False
    if version.status is not DocumentStatus.READY:
        raise ApiException(409, "Cette version est signée : elle ne se modifie plus.", "document_locked")
    version.status = DocumentStatus.DRAFT
    version.draft_validated_at = None
    document.status = DocumentStatus.DRAFT
    touch(document)
    return True


def delete_document(db: Session, document: Document) -> None:
    """Suppression réelle d'un document jamais signé (versions, réponses et texte en cascade)."""
    if is_signed(db, document) or document.status not in (DocumentStatus.DRAFT, DocumentStatus.READY):
        raise ApiException(409, "Un document signé ne se supprime pas.", "document_signed")
    if db.scalar(select(exists().where(Document.project_id == document.id))):
        raise ApiException(
            409, "Un rapport de projet porte sur ce document : supprimez-le d'abord.", "document_in_use"
        )
    db.delete(document)


def template_of(db: Session, version: DocumentVersion) -> DocumentTemplate:
    template = db.get(DocumentTemplate, version.template_id)
    assert template is not None
    return template


def active_template_summaries(db: Session, organisation_id: int) -> list[DocumentTemplate]:
    return sorted(active_templates(db, organisation_id).values(), key=lambda t: t.document_type.value)
