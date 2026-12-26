"""Modèles Word : contrôle du fichier, versions et questions (questions par défaut : décision D5)."""

import io
import re
import zipfile
from dataclasses import dataclass

from sqlalchemy import func, select, update
from sqlalchemy.orm import Session, selectinload

from app.core.errors import RuleError
from app.models.enums import AnswerType, DocumentType
from app.models.file import StoredFile
from app.models.template import DocumentTemplate, TemplateQuestion

DOCX_MIME = "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
BODY_TAG = "{{corps}}"
# Taille maximale du texte décompressé lu dans le Word (protection contre les archives piégées).
_MAX_XML = 30 * 1024 * 1024


def docx_problem(content: bytes) -> str | None:
    """Pourquoi ce fichier n'est pas un modèle utilisable, ou None."""
    not_word = "Ce fichier n'est pas un document Word (.docx)."
    try:
        archive = zipfile.ZipFile(io.BytesIO(content))
        with archive.open("word/document.xml") as stream:
            xml = stream.read(_MAX_XML + 1)
    except (zipfile.BadZipFile, KeyError, RuntimeError, NotImplementedError, OSError, EOFError):
        return not_word
    if len(xml) > _MAX_XML:
        return "Ce document Word est trop volumineux."
    # Word découpe souvent un mot en plusieurs morceaux : on lit le texte sans les balises XML.
    text = re.sub(r"<[^>]*>", "", xml.decode("utf-8", errors="replace"))
    if BODY_TAG not in text:
        return f"La balise {BODY_TAG} est introuvable dans ce document."
    return None


@dataclass(frozen=True)
class QuestionData:
    section: str
    key: str
    label: str
    answer_type: AnswerType
    required: bool


def _q(section: str, key: str, label: str, answer: str = "long", required: bool = True):
    return QuestionData(section, key, label, AnswerType(answer), required)


DEFAULT_QUESTIONS: dict[DocumentType, list[QuestionData]] = {
    DocumentType.DPJ: [
        _q("Présentation", "idee", "Quelle est l'idée du projet ?"),
        _q("Présentation", "public", "À qui s'adresse le projet ?", "short"),
        _q("Mise en œuvre", "actions", "Quelles sont les principales actions ?"),
        _q("Budget", "budget", "Quel est le budget prévisionnel ?", "number"),
        _q("Suivi", "indicateurs", "Comment mesurerez-vous les résultats ?", required=False),
    ],
    DocumentType.RMC: [
        _q("Activités réalisées", "activites", "Quelles activités ont été réalisées ce mois-ci ?"),
        _q("Difficultés", "difficultes", "Quelles difficultés avez-vous rencontrées ?", required=False),
        _q("Suites à donner", "suites", "Quelles sont les prochaines étapes ?"),
    ],
    DocumentType.RPJ: [
        _q("Réalisation", "realisation", "Comment le projet s'est-il déroulé ?"),
        _q("Résultats", "resultats", "Quels résultats avez-vous obtenus ?"),
        _q("Budget", "budget_realise", "Quel budget a été dépensé ?", "number"),
        _q("Enseignements", "enseignements", "Que retenez-vous pour les prochains projets ?", required=False),
    ],
    DocumentType.PRO: [],
}


def check_questions(document_type: DocumentType, questions: list[QuestionData]) -> None:
    if document_type is DocumentType.PRO:
        if questions:
            raise RuleError("La procuration n'a pas de questionnaire.", "questions")
        return
    if not questions:
        raise RuleError("Ajoutez au moins une question.", "questions")
    for index, question in enumerate(questions):
        if any(other.key == question.key for other in questions[:index]):
            raise RuleError(f"La clé « {question.key} » est utilisée deux fois.", f"questions.{index}.key")


def active_templates(db: Session, organisation_id: int) -> dict[DocumentType, DocumentTemplate]:
    templates = db.scalars(
        select(DocumentTemplate)
        .options(selectinload(DocumentTemplate.questions))
        .where(DocumentTemplate.organisation_id == organisation_id, DocumentTemplate.is_active)
    )
    return {template.document_type: template for template in templates}


def find_template(db: Session, organisation_id: int, template_id: int) -> DocumentTemplate | None:
    return db.scalars(
        select(DocumentTemplate)
        .options(selectinload(DocumentTemplate.questions))
        .where(
            DocumentTemplate.id == template_id, DocumentTemplate.organisation_id == organisation_id
        )
    ).one_or_none()


def find_template_file(db: Session, organisation_id: int, file_id: int) -> StoredFile | None:
    """Fichier Word déposé par cette organisation."""
    return db.scalars(
        select(StoredFile).where(
            StoredFile.id == file_id,
            StoredFile.organisation_id == organisation_id,
            StoredFile.mime_type == DOCX_MIME,
        )
    ).one_or_none()


def create_version(
    db: Session,
    *,
    organisation_id: int,
    document_type: DocumentType,
    title: str,
    file: StoredFile | None,
    questions: list[QuestionData] | None,
    created_by_id: int,
) -> DocumentTemplate:
    """Nouvelle version active. Sans fichier : celui de la version active. Sans questions : celles
    de la version active, sinon les questions par défaut du type. Les documents déjà créés gardent
    la version qu'ils utilisaient."""
    current = active_templates(db, organisation_id).get(document_type)
    if file is None:
        if current is None:
            raise RuleError("Choisissez le fichier Word du modèle.", "fileId")
        file_id = current.file_id
    else:
        file_id = file.id

    if questions is None:
        questions = (
            [
                QuestionData(q.section, q.key, q.label, q.answer_type, q.required)
                for q in current.questions
            ]
            if current
            else DEFAULT_QUESTIONS[document_type]
        )
    check_questions(document_type, questions)

    version = (
        db.scalar(
            select(func.max(DocumentTemplate.version)).where(
                DocumentTemplate.organisation_id == organisation_id,
                DocumentTemplate.document_type == document_type,
            )
        )
        or 0
    ) + 1
    db.execute(
        update(DocumentTemplate)
        .where(
            DocumentTemplate.organisation_id == organisation_id,
            DocumentTemplate.document_type == document_type,
            DocumentTemplate.is_active,
        )
        .values(is_active=False)
    )
    db.flush()
    template = DocumentTemplate(
        organisation_id=organisation_id,
        document_type=document_type,
        version=version,
        title=title,
        file_id=file_id,
        is_active=True,
        created_by_id=created_by_id,
        questions=[
            TemplateQuestion(
                position=position,
                section=question.section,
                key=question.key,
                label=question.label,
                answer_type=question.answer_type,
                required=question.required,
            )
            for position, question in enumerate(questions)
        ],
    )
    db.add(template)
    db.flush()
    return template
