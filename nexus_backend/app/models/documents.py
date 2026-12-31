"""Documents, du contexte au brouillon validé (lots 5 et 8).

Cycle d'une version : `draft` (questionnaire, puis texte rédigé) → `ready` (texte figé).
La signature, la décision du SG et les versions suivantes : `signing.py` et `reviews.py` (lot 6).

Chaque version fige deux choses à sa création : le modèle général actif du type (questionnaire
et rubriques, `general_models.py`) et le gabarit actif de l'organisation (le Word de sortie).
"""

from dataclasses import dataclass
from datetime import UTC, date, datetime
from typing import Any

from sqlalchemy import exists, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.errors import ApiException, RuleError, field_errors
from app.models.access import Access, Role
from app.models.configuration import active_mandate
from app.models.answers import MONTHS, clean_answer, day_label, problems
from app.models.document import Document, DocumentAnswer, DocumentSection, DocumentVersion, Signature
from app.models.drafting import (
    SECTION_LIMIT,
    SectionContent,
    contents,
    included_sections,
    section_title,
    write_sections,
)
from app.models.enums import DocumentStatus, DocumentType
from app.models.general_model import GeneralModel
from app.models.general_models import active_model
from app.models.mandate import Commission, Mandate
from app.models.organisation import Organisation
from app.models.template import DocumentTemplate
from app.models.templates import active_templates
from app.models.user import User

# Rôle nécessaire pour créer chaque type (la procuration n'est jamais enregistrée).
REQUIRED_ROLE = {
    DocumentType.DPJ: Role.PROJECT_LEAD,
    DocumentType.RMC: Role.UNIT_HEAD,
    DocumentType.RPJ: Role.PROJECT_LEAD,
}

__all__ = ["MONTHS", "SECTION_LIMIT"]
PROJECT_LEAD_LABEL = "Directeur de projet"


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
    model = active_model(db, data.document_type)
    if model is None:
        raise ApiException(
            409,
            "Aucun modèle n'est encore publié pour ce type de document. Prévenez l'administrateur de NEXUS.",
            "model_missing",
        )
    template = active_templates(db, organisation.id).get(data.document_type)
    if template is None:
        raise ApiException(
            409,
            "Aucun gabarit Word n'est configuré pour ce type de document. Prévenez le secrétariat.",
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

    version = DocumentVersion(version=1, template_id=template.id, model_id=model.id, status=DocumentStatus.DRAFT)
    questions = model.definition["questions"]
    if data.document_type is DocumentType.DPJ:
        title_question = next((q for q in questions if q["project_title"]), None)
        if title_question is not None:
            version.answers.append(DocumentAnswer(question_code=title_question["code"], value=document.title))
    elif data.document_type is DocumentType.RPJ:
        version.answers.extend(_prefilled(db, questions, project))
    document.versions.append(version)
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


def _prefilled(db: Session, questions: list[dict], project: Document) -> list[DocumentAnswer]:
    """Réponses du rapport de projet reprises du document de projet (`prefill_from`). Pour un
    tableau, seules les colonnes présentes des deux côtés sont reprises."""
    source = current_version(project)
    source_questions = {q["code"]: q for q in model_of(db, source).definition["questions"]}
    values = answers_of(source)
    prefilled = []
    for question in questions:
        origin = question["prefill_from"]
        if not origin or origin["question"] not in values:
            continue
        value = values[origin["question"]]
        source_question = source_questions.get(origin["question"])
        if question["answer_type"] == "table":
            if not isinstance(value, list) or source_question is None:
                continue
            codes = [c["code"] for c in question["columns"]]
            rows = [{code: row.get(code, "") for code in codes} for row in value]
            value = [row for row in rows if any(row.values())] or None
        elif isinstance(value, list):
            continue
        if value is not None:
            prefilled.append(DocumentAnswer(question_code=question["code"], value=value))
    return prefilled


def model_of(db: Session, version: DocumentVersion) -> GeneralModel:
    model = db.get(GeneralModel, version.model_id)
    assert model is not None
    return model


def questions_of(db: Session, version: DocumentVersion) -> list[dict]:
    return model_of(db, version).definition["questions"]


def answers_of(version: DocumentVersion) -> dict[str, Any]:
    return {answer.question_code: answer.value for answer in version.answers if answer.value is not None}


def section_contents(db: Session, version: DocumentVersion) -> list[SectionContent]:
    return contents(model_of(db, version).definition, answers_of(version), version.sections)


def check_editable(version: DocumentVersion) -> None:
    if version.status is DocumentStatus.READY:
        raise ApiException(
            409, "Le texte est validé : revenez au brouillon pour le modifier.", "document_locked"
        )
    if version.status is not DocumentStatus.DRAFT:
        raise ApiException(409, "Cette version est signée : elle ne se modifie plus.", "document_locked")


def save_answers(db: Session, document: Document, answers: list[tuple[str, Any]]) -> None:
    """Enregistre les réponses reçues (les autres ne changent pas). Une réponse vide est effacée.

    La réponse qui porte le titre du projet (`project_title`) renomme le document.
    """
    version = current_version(document)
    check_editable(version)
    by_code = {question["code"]: question for question in questions_of(db, version)}
    stored = {answer.question_code: answer for answer in version.answers}
    for index, (code, raw) in enumerate(answers):
        question = by_code.get(code)
        if question is None:
            raise RuleError("Cette question n'existe pas dans ce modèle.", f"answers.{index}.code")
        value = clean_answer(question, raw, f"answers.{index}.value")
        answer = stored.get(code)
        if answer is None:
            answer = DocumentAnswer(question_code=code)
            version.answers.append(answer)
            stored[code] = answer
        answer.value = value
        if question["project_title"] and value:
            document.title = (value if document.document_type is DocumentType.DPJ else f"Bilan · {value}")[:200]
    touch(document)


# ── Rédaction du brouillon (décision D9 : par IA, rubrique par rubrique) ──


def author_role(db: Session, document: Document) -> str:
    """Fonction de l'auteur pour ce document (contexte de la rédaction)."""
    if document.document_type is DocumentType.RMC and document.commission_id:
        organisation = db.get(Organisation, document.organisation_id)
        commission = db.get(Commission, document.commission_id)
        assert organisation is not None and commission is not None
        return f"{organisation.commission_head_label} · {commission.name}"
    return PROJECT_LEAD_LABEL


def period_of(document: Document) -> str:
    if document.period_month:
        return month_label(document.period_month)
    if document.period_label:
        return document.period_label
    if document.planned_date:
        return day_label(document.planned_date)
    return ""


def draft_context(db: Session, document: Document) -> dict[str, str]:
    organisation = db.get(Organisation, document.organisation_id)
    author = db.get(User, document.author_id)
    mandate = db.get(Mandate, document.mandate_id)
    assert organisation is not None and author is not None and mandate is not None
    commission = db.get(Commission, document.commission_id) if document.commission_id else None
    name = " ".join(part for part in (author.first_name, author.last_name) if part) or author.email
    return {
        "Organisation": organisation.name,
        "Type de document": document.document_type.value,
        "Titre": document.title,
        "Auteur": name,
        "Fonction": author_role(db, document),
        "Commission": commission.name if commission else "",
        "Période": period_of(document),
        "Mandat": mandate.name,
        "Date": day_label(datetime.now(UTC).date()),
    }


def write_draft(db: Session, document: Document) -> DocumentVersion:
    """Rédige le texte à partir des réponses, par IA.

    Refusé tant qu'une réponse obligatoire manque (ou est trop courte). Première fois : crée les
    rubriques. Ensuite, seules les rubriques que l'auteur n'a pas corrigées sont réécrites ; ses
    corrections sont gardées telles quelles, et l'IA n'est appelée que s'il reste à réécrire.
    """
    version = current_version(document)
    check_editable(version)
    definition = model_of(db, version).definition
    answers = answers_of(version)
    if missing := problems(definition["questions"], answers):
        raise field_errors(missing)

    included = included_sections(definition, answers)
    existing = {section.code: section for section in version.sections}
    edited = {
        code
        for code, section in existing.items()
        if section.generated_body is not None and section.body != section.generated_body
    }
    texts = write_sections(
        definition, answers, draft_context(db, document), [s for s in included if s["code"] not in edited]
    )

    # Positions provisoires d'abord : la contrainte (version, position) reste respectée.
    for section in version.sections:
        section.position = -1 - section.position
    db.flush()
    kept = set()
    for position, definition_section in enumerate(included):
        code = definition_section["code"]
        kept.add(code)
        section = existing.get(code)
        if section is None:
            section = DocumentSection(code=code, body="", generated_body="")
            version.sections.append(section)
        section.position = position
        section.title = section_title(definition_section)
        if code in texts:
            if code not in edited:
                section.body = texts[code]
            section.generated_body = texts[code]
    # Rubriques devenues sans objet : retirées, sauf si l'auteur les a corrigées.
    for code, section in existing.items():
        if code not in kept:
            if code in edited:
                section.position = len(kept)
                kept.add(code)
            else:
                version.sections.remove(section)
    db.flush()
    version.sections.sort(key=lambda s: s.position)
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
