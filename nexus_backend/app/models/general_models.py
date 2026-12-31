"""Modèles généraux (lot 8) : lecture et contrôle du YAML, versions, suppression.

Un modèle décrit, pour un type de document, les rubriques du texte et le questionnaire qui les
alimente ; il est commun à toutes les organisations. Le Word de sortie (le gabarit) reste propre
à chaque organisation : voir `app/models/templates.py`.

Le YAML déposé est gardé tel quel (`source`) ; sa lecture contrôlée est rangée dans
`definition`, sous la forme décrite par `parse_model`. Les fichiers de départ sont dans
`app/seeders/general_models/`.
"""

import re
from typing import Any

import yaml
from sqlalchemy import exists, func, select, update
from sqlalchemy.orm import Session

from app.core.errors import ApiException
from app.models.document import DocumentVersion
from app.models.enums import DocumentType
from app.models.general_model import GeneralModel

MODEL_LIMIT = 200 * 1024

# Noms des types dans les fichiers YAML.
YAML_TYPES = {
    "document_projet": DocumentType.DPJ,
    "rapport_commission": DocumentType.RMC,
    "rapport_projet": DocumentType.RPJ,
    "procuration": DocumentType.PRO,
}
TYPE_LABELS = {
    DocumentType.DPJ: "Document de projet",
    DocumentType.RMC: "Rapport mensuel de commission",
    DocumentType.RPJ: "Rapport de projet",
    DocumentType.PRO: "Procuration",
}
ANSWER_TYPES = ("text_short", "text_long", "number", "date", "time", "table")
COLUMN_TYPES = ("text", "number", "date")
PARAGRAPH_STYLES = ("normal", "list")

_SECTION_CODE = re.compile(r"^[a-z][a-z0-9_]{0,39}$")
_QUESTION_CODE = re.compile(r"^[A-Za-z][A-Za-z0-9_-]{0,29}$")
MAX_SECTIONS = 30
MAX_QUESTIONS = 60
MAX_COLUMNS = 8


class ModelError(Exception):
    """Le YAML ne décrit pas un modèle utilisable. Le message dit où et pourquoi."""


def _fail(where: str, message: str) -> ModelError:
    return ModelError(f"{where} : {message}" if where else message)


# ── Lecture du YAML ──


def _text(data: dict, key: str, where: str, *, limit: int, required: bool = True) -> str:
    value = data.get(key)
    if value is None or (isinstance(value, str) and not value.strip()):
        if required:
            raise _fail(where, f"« {key} » est obligatoire.")
        return ""
    if not isinstance(value, (str, int, float)) or isinstance(value, bool):
        raise _fail(where, f"« {key} » doit être un texte.")
    value = str(value).strip()
    if "\x00" in value:
        raise _fail(where, f"« {key} » contient un caractère non autorisé.")
    if len(value) > limit:
        raise _fail(where, f"« {key} » : {limit} caractères au plus.")
    return value


def _bool(data: dict, key: str, where: str, default: bool = False) -> bool:
    value = data.get(key, default)
    if value is None:
        return default
    if not isinstance(value, bool):
        raise _fail(where, f"« {key} » doit valoir true ou false.")
    return value


def _int(data: dict, key: str, where: str, *, default: int | None, limit: int) -> int | None:
    value = data.get(key, default)
    if value is None:
        return default
    if not isinstance(value, int) or isinstance(value, bool) or not 0 <= value <= limit:
        raise _fail(where, f"« {key} » doit être un nombre entier entre 0 et {limit}.")
    return value


def _list(data: dict, key: str, where: str) -> list:
    value = data.get(key)
    if value is None:
        return []
    if not isinstance(value, list):
        raise _fail(where, f"« {key} » doit être une liste.")
    return value


def _mapping(value: Any, where: str) -> dict:
    if not isinstance(value, dict):
        raise _fail(where, "chaque élément doit être un ensemble de clés (« code: … »).")
    return value


def _columns(raw: list, where: str) -> list[dict]:
    if not raw:
        raise _fail(where, "un tableau doit avoir au moins une colonne (« columns »).")
    if len(raw) > MAX_COLUMNS:
        raise _fail(where, f"{MAX_COLUMNS} colonnes au plus.")
    columns: list[dict] = []
    for index, item in enumerate(raw):
        at = f"{where}, colonne {index + 1}"
        item = _mapping(item, at)
        code = _text(item, "code", at, limit=40)
        if not _SECTION_CODE.match(code):
            raise _fail(at, f"le code « {code} » doit être en minuscules, sans espace (ex. montant_prevu).")
        if any(c["code"] == code for c in columns):
            raise _fail(at, f"le code « {code} » est utilisé deux fois.")
        kind = _text(item, "type", at, limit=20, required=False) or "text"
        if kind not in COLUMN_TYPES:
            raise _fail(at, f"type « {kind} » inconnu ({', '.join(COLUMN_TYPES)}).")
        columns.append({"code": code, "label": _text(item, "label", at, limit=80), "type": kind})
    return columns


def _sections(raw: list) -> list[dict]:
    if not raw:
        raise _fail("", "« sections » est obligatoire : au moins une rubrique.")
    if len(raw) > MAX_SECTIONS:
        raise _fail("sections", f"{MAX_SECTIONS} rubriques au plus.")
    sections: list[dict] = []
    for index, item in enumerate(raw):
        at = f"Rubrique {index + 1}"
        item = _mapping(item, at)
        code = _text(item, "code", at, limit=40)
        at = f"Rubrique « {code} »"
        if not _SECTION_CODE.match(code):
            raise _fail(at, "le code doit être en minuscules, sans espace ni accent (ex. activites).")
        if any(s["code"] == code for s in sections):
            raise _fail(at, "ce code est utilisé deux fois.")
        block = _text(item, "word_block", at, limit=40, required=False) or code
        if not _SECTION_CODE.match(block):
            raise _fail(at, "« word_block » doit être en minuscules, sans espace ni accent.")
        style = _text(item, "paragraph_style", at, limit=20, required=False) or "normal"
        if style not in PARAGRAPH_STYLES:
            raise _fail(at, f"« paragraph_style » vaut {' ou '.join(PARAGRAPH_STYLES)}.")
        sections.append(
            {
                "code": code,
                "numbering": _text(item, "numbering", at, limit=10, required=False),
                "title": _text(item, "title", at, limit=120),
                "required": _bool(item, "required", at, True),
                "word_block": block,
                "paragraph_style": style,
                "writing_instruction": _text(item, "writing_instruction", at, limit=2000, required=False),
                "max_words": _int(item, "max_words", at, default=None, limit=2000),
            }
        )
    return sections


def _questions(
    raw: list, document_type: DocumentType, sections: list[dict], *, fields: bool = False
) -> list[dict]:
    noun = "Champ" if fields else "Question"
    if not raw:
        key = "fields" if fields else "questions"
        raise _fail("", f"« {key} » est obligatoire : au moins une question.")
    if len(raw) > MAX_QUESTIONS:
        raise _fail("", f"{MAX_QUESTIONS} questions au plus.")
    section_codes = {s["code"] for s in sections}
    questions: list[dict] = []
    for index, item in enumerate(raw):
        at = f"{noun} {index + 1}"
        item = _mapping(item, at)
        code = _text(item, "code", at, limit=30)
        at = f"{noun} « {code} »"
        if not _QUESTION_CODE.match(code):
            raise _fail(at, "le code ne doit contenir que des lettres, des chiffres, « - » ou « _ ».")
        if any(q["code"] == code for q in questions):
            raise _fail(at, "ce code est utilisé deux fois.")

        kind = _text(item, "type" if fields else "answer_type", at, limit=20)
        if fields and kind == "text":
            kind = "text_short"
        if kind not in ANSWER_TYPES:
            raise _fail(at, f"type de réponse « {kind} » inconnu ({', '.join(ANSWER_TYPES)}).")
        columns = _columns(_list(item, "columns", at), at) if kind == "table" else []

        feeds: list[str] = []
        if not fields:
            for feed in _list(item, "feeds", at):
                if not isinstance(feed, str) or feed not in section_codes:
                    raise _fail(at, f"« feeds » cite la rubrique « {feed} », qui n'existe pas.")
                if feed not in feeds:
                    feeds.append(feed)
            if not feeds:
                raise _fail(at, "« feeds » doit citer au moins une rubrique.")

        if item.get("show_if") is not None:
            raise _fail(at, "« show_if » n'est pas encore pris en charge : laissez-le à null.")

        prefill = item.get("prefill_from")
        if prefill is not None:
            prefill = _mapping(prefill, f"{at}, prefill_from")
            source = YAML_TYPES.get(str(prefill.get("type", "")))
            if document_type is not DocumentType.RPJ or source is not DocumentType.DPJ:
                raise _fail(
                    at,
                    "« prefill_from » ne sert que dans le rapport de projet, depuis le document de "
                    "projet (type: document_projet).",
                )
            prefill = {"type": source.value, "question": _text(prefill, "question", at, limit=30)}

        project_title = _bool(item, "project_title", at)
        if project_title:
            if document_type not in (DocumentType.DPJ, DocumentType.RPJ) or kind != "text_short":
                raise _fail(at, "« project_title » ne vaut que pour une réponse courte d'un projet.")
            if any(q["project_title"] for q in questions):
                raise _fail(at, "une seule question peut porter le titre du projet.")

        order = item.get("order", index + 1)
        if not isinstance(order, (int, float)) or isinstance(order, bool):
            raise _fail(at, "« order » doit être un nombre.")
        questions.append(
            {
                "code": code,
                "order": order,
                "text": _text(item, "label" if fields else "text", at, limit=300),
                "help": _text(item, "help", at, limit=1000, required=False),
                "answer_type": kind,
                "required": _bool(item, "required", at, False),
                "feeds": feeds,
                "evaluate": _bool(item, "evaluate", at),
                "min_chars": _int(item, "min_chars", at, default=0, limit=5000) or 0,
                "columns": columns,
                "prefill_from": prefill,
                "project_title": project_title,
            }
        )
    questions.sort(key=lambda q: q["order"])
    return questions


def parse_model(source: str) -> tuple[DocumentType, dict[str, Any]]:
    """Le type et la définition contrôlée d'un modèle, ou ModelError."""
    if len(source.encode("utf-8")) > MODEL_LIMIT:
        raise ModelError(f"Ce fichier dépasse {MODEL_LIMIT // 1024} Ko.")
    try:
        data = yaml.safe_load(source)
    except yaml.YAMLError as error:
        mark = getattr(error, "problem_mark", None)
        where = f" (ligne {mark.line + 1})" if mark is not None else ""
        raise ModelError(f"Ce fichier n'est pas un YAML valide{where}.") from None
    if not isinstance(data, dict):
        raise ModelError("Ce fichier ne décrit pas un modèle : il doit commencer par « document_type: … ».")

    name = str(data.get("document_type", "")).strip()
    document_type = YAML_TYPES.get(name)
    if document_type is None:
        raise _fail("document_type", f"« {name} » inconnu ({', '.join(YAML_TYPES)}).")

    definition: dict[str, Any] = {
        "document_type": document_type.value,
        "model_version": _int(data, "model_version", "", default=1, limit=10_000),
        "language": _text(data, "language", "", limit=10, required=False) or "fr",
        "voice": _text(data, "voice", "", limit=500, required=False),
        "title_format": _text(data, "title_format", "", limit=200, required=False),
        "system_fields": [str(f) for f in _list(data, "system_fields", "")],
        "sections": [],
        "questions": [],
        "fixed_text": None,
    }
    if document_type is DocumentType.PRO:
        fixed = data.get("fixed_text")
        if fixed is None:
            raise _fail("", "« fixed_text » est obligatoire pour la procuration.")
        if isinstance(fixed, str):
            fixed = {"code": "principal", "text": fixed}
        fixed = _mapping(fixed, "fixed_text")
        definition["fixed_text"] = {
            "code": _text(fixed, "code", "fixed_text", limit=40, required=False) or "principal",
            "text": _text(fixed, "text", "fixed_text", limit=5000),
        }
        definition["questions"] = _questions(
            _list(data, "fields", ""), document_type, [], fields=True
        )
    else:
        definition["sections"] = _sections(_list(data, "sections", ""))
        definition["questions"] = _questions(
            _list(data, "questions", ""), document_type, definition["sections"]
        )
    return document_type, definition


# ── Versions ──


def model_not_found() -> ApiException:
    return ApiException(404, "Ce modèle n'existe pas.", "model_not_found")


def list_models(db: Session) -> list[GeneralModel]:
    return list(
        db.scalars(select(GeneralModel).order_by(GeneralModel.document_type, GeneralModel.version.desc()))
    )


def active_model(db: Session, document_type: DocumentType) -> GeneralModel | None:
    return db.scalars(
        select(GeneralModel).where(GeneralModel.document_type == document_type, GeneralModel.is_active)
    ).one_or_none()


def model_in_use(db: Session, model: GeneralModel) -> bool:
    return bool(db.scalar(select(exists().where(DocumentVersion.model_id == model.id))))


def publish_model(
    db: Session, source: str, *, file_name: str, created_by_id: int | None
) -> GeneralModel:
    """Nouvelle version active du modèle du type décrit par le fichier. Les documents déjà créés
    gardent la version qu'ils utilisaient."""
    try:
        document_type, definition = parse_model(source)
    except ModelError as error:
        raise ApiException(422, str(error), "model_invalid") from None
    version = (
        db.scalar(
            select(func.max(GeneralModel.version)).where(GeneralModel.document_type == document_type)
        )
        or 0
    ) + 1
    db.execute(
        update(GeneralModel)
        .where(GeneralModel.document_type == document_type, GeneralModel.is_active)
        .values(is_active=False)
    )
    db.flush()
    model = GeneralModel(
        document_type=document_type,
        version=version,
        title=TYPE_LABELS[document_type],
        file_name=file_name[:255] or f"{document_type.value.lower()}.yaml",
        source=source,
        definition=definition,
        is_active=True,
        created_by_id=created_by_id,
    )
    db.add(model)
    db.flush()
    return model


def delete_model(db: Session, model: GeneralModel) -> None:
    """Refusé si un document utilise cette version. La version active supprimée laisse la place
    à la plus récente des autres."""
    if model_in_use(db, model):
        raise ApiException(
            409,
            "Des documents utilisent cette version : publiez plutôt une nouvelle version.",
            "model_in_use",
        )
    was_active = model.is_active
    document_type = model.document_type
    db.delete(model)
    db.flush()
    if was_active:
        latest = db.scalars(
            select(GeneralModel)
            .where(GeneralModel.document_type == document_type)
            .order_by(GeneralModel.version.desc())
            .limit(1)
        ).one_or_none()
        if latest is not None:
            latest.is_active = True
            db.flush()


def activate_model(db: Session, model: GeneralModel) -> None:
    """Remet en service une version précédente (après une erreur de publication, par exemple)."""
    if model.is_active:
        return
    db.execute(
        update(GeneralModel)
        .where(GeneralModel.document_type == model.document_type, GeneralModel.is_active)
        .values(is_active=False)
    )
    db.flush()
    model.is_active = True
    db.flush()
