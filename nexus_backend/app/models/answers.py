"""Réponses au questionnaire d'un modèle général : contrôle selon le type, affichage, tableaux.

Une question est un élément de `definition["questions"]` (voir `app/models/general_models.py`).
Valeur enregistrée : une chaîne (texte, nombre, date ISO, heure « HH:MM »), ou pour un tableau
une liste de lignes `{ code_colonne: texte }`. Une réponse vide n'est pas enregistrée.
"""

import re
from datetime import date
from typing import Any

from app.core.errors import RuleError

MONTHS = (
    "janvier", "février", "mars", "avril", "mai", "juin",
    "juillet", "août", "septembre", "octobre", "novembre", "décembre",
)  # fmt: skip

SHORT_LIMIT = 500
LONG_LIMIT = 10_000
CELL_LIMIT = 500
MAX_ROWS = 50

_NUMBER = re.compile(r"^-?\d+([.,]\d+)?$")
_TIME = re.compile(r"^([01]?\d|2[0-3])\s*[:hH]\s*([0-5]\d)?$")
_SPACES = re.compile(r"[\s\u00a0\u202f]")


def day_label(day: date) -> str:
    return f"{day.day} {MONTHS[day.month - 1]} {day.year}"


def _plain(raw: Any, field: str) -> str:
    if raw is None:
        return ""
    if isinstance(raw, bool) or not isinstance(raw, (str, int, float)):
        raise RuleError("Réponse attendue sous forme de texte.", field)
    value = str(raw).replace("\r\n", "\n").strip()
    if "\x00" in value:
        raise RuleError("Ce texte contient un caractère non autorisé.", field)
    return value


def _number(value: str, field: str) -> str:
    if not _NUMBER.match(_SPACES.sub("", value)) or len(value) > 40:
        raise RuleError("Saisissez un nombre.", field)
    return value


def _date(value: str, field: str) -> str:
    try:
        return date.fromisoformat(value).isoformat()
    except ValueError:
        raise RuleError("Saisissez une date valide.", field) from None


def _time(value: str, field: str) -> str:
    match = _TIME.match(value)
    if not match:
        raise RuleError("Saisissez une heure (ex. 15:30).", field)
    return f"{int(match.group(1)):02d}:{match.group(2) or '00'}"


def _rows(question: dict, raw: Any, field: str) -> list[dict[str, str]] | None:
    if raw is None or raw == "":
        return None
    if not isinstance(raw, list):
        raise RuleError("Réponse attendue sous forme de tableau.", field)
    if len(raw) > MAX_ROWS:
        raise RuleError(f"{MAX_ROWS} lignes au plus.", field)
    columns = question["columns"]
    codes = {column["code"] for column in columns}
    rows: list[dict[str, str]] = []
    for index, item in enumerate(raw):
        if not isinstance(item, dict) or not set(item) <= codes:
            raise RuleError("Cette ligne ne correspond pas aux colonnes du tableau.", f"{field}.{index}")
        row: dict[str, str] = {}
        for column in columns:
            at = f"{field}.{index}.{column['code']}"
            value = _plain(item.get(column["code"]), at)
            if "\n" in value:
                raise RuleError("Une cellule tient sur une seule ligne.", at)
            if len(value) > CELL_LIMIT:
                raise RuleError(f"{CELL_LIMIT} caractères au plus.", at)
            if value and column["type"] == "number":
                value = _number(value, at)
            elif value and column["type"] == "date":
                value = _date(value, at)
            row[column["code"]] = value
        if any(row.values()):  # les lignes vides sont retirées
            rows.append(row)
    return rows or None


def clean_answer(question: dict, raw: Any, field: str) -> Any:
    """La réponse telle qu'elle sera enregistrée, ou None si elle est vide."""
    kind = question["answer_type"]
    if kind == "table":
        return _rows(question, raw, field)
    value = _plain(raw, field)
    if not value:
        return None
    if kind == "text_short":
        if "\n" in value:
            raise RuleError("Réponse sur une seule ligne.", field)
        if len(value) > SHORT_LIMIT:
            raise RuleError(f"{SHORT_LIMIT} caractères au plus.", field)
    elif kind == "text_long":
        if len(value) > LONG_LIMIT:
            raise RuleError(f"{LONG_LIMIT} caractères au plus.", field)
    elif kind == "number":
        value = _number(value, field)
    elif kind == "date":
        value = _date(value, field)
    elif kind == "time":
        value = _time(value, field)
    return value


def is_empty(value: Any) -> bool:
    return value is None or value == "" or value == []


def problems(questions: list[dict], answers: dict[str, Any]) -> dict[str, str]:
    """Ce qui empêche de rédiger : réponses obligatoires manquantes ou trop courtes."""
    found: dict[str, str] = {}
    for question in questions:
        value = answers.get(question["code"])
        field = f"answers.{question['code']}"
        if is_empty(value):
            if question["required"]:
                found[field] = "Cette question est obligatoire."
        elif (
            question["answer_type"] in ("text_short", "text_long")
            and len(value) < question["min_chars"]
        ):
            found[field] = f"{question['min_chars']} caractères au minimum."
    return found


def cell_label(column: dict, value: str) -> str:
    if value and column["type"] == "date":
        return day_label(date.fromisoformat(value))
    return value


def shown(question: dict, value: Any) -> str:
    """La réponse en toutes lettres, pour la rédaction et la procuration."""
    if is_empty(value):
        return ""
    kind = question["answer_type"]
    if kind == "date":
        return day_label(date.fromisoformat(value))
    if kind == "time":
        hours, minutes = value.split(":")
        return f"{int(hours)} h {minutes}" if minutes != "00" else f"{int(hours)} h"
    if kind == "table":
        lines = []
        for row in value:
            cells = [
                f"{column['label']} : {cell_label(column, row.get(column['code'], ''))}"
                for column in question["columns"]
                if row.get(column["code"])
            ]
            lines.append("- " + " ; ".join(cells))
        return "\n".join(lines)
    return str(value)


def table_of(question: dict, value: Any) -> dict[str, Any] | None:
    """Tableau prêt à afficher ou à écrire dans le Word : en-têtes et cellules en texte."""
    if is_empty(value):
        return None
    columns = question["columns"]
    return {
        "question": question["code"],
        "columns": [column["label"] for column in columns],
        "numeric": [column["type"] == "number" for column in columns],
        "rows": [[cell_label(column, row.get(column["code"], "")) for column in columns] for row in value],
    }
