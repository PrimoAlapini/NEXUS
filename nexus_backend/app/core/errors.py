"""Erreurs de l'API au format du contrat : `{ detail, code? }` (voir docs/contrat-api.md)."""

from typing import Any

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse


class ApiException(Exception):
    """Erreur métier. `code` permet au frontend de réagir sans dépendre du texte."""

    def __init__(
        self,
        status: int,
        detail: str | list[dict[str, Any]],
        code: str | None = None,
        headers: dict[str, str] | None = None,
    ) -> None:
        super().__init__(str(detail))
        self.status = status
        self.detail = detail
        self.code = code
        self.headers = headers


class RuleError(Exception):
    """Règle métier non respectée, levée par les modèles.

    Avec `field` (chemin du champ, ex. `commissions.2.name`) : 422 rattachée à ce champ.
    Sinon : 409 `{ detail, code }`.
    """

    def __init__(self, message: str, field: str | None = None, code: str | None = None) -> None:
        super().__init__(message)
        self.message = message
        self.field = field
        self.code = code


def field_error(field: str, message: str) -> ApiException:
    """Erreur métier rattachée à un champ : même format qu'une 422 de validation."""
    return field_errors({field: message})


def field_errors(messages: dict[str, str]) -> ApiException:
    return ApiException(
        422,
        [
            {"loc": ["body", *_path(field)], "msg": message, "type": "business_rule"}
            for field, message in messages.items()
        ],
    )


def _path(field: str) -> list[str | int]:
    return [int(part) if part.isdecimal() else part for part in field.split(".")]


def error_body(detail: Any, code: str | None = None) -> dict[str, Any]:
    return {"detail": detail, "code": code} if code else {"detail": detail}


def _french_message(error: dict[str, Any]) -> str:
    kind, context = error["type"], error.get("ctx") or {}
    if kind == "value_error":  # ValueError levée par nos validateurs, déjà en français.
        return str(context.get("error", "Valeur invalide."))
    if kind == "missing" or (kind == "string_too_short" and context.get("min_length") == 1):
        return "Ce champ est obligatoire."
    if kind == "string_too_short":
        return f"{context['min_length']} caractères au minimum."
    if kind == "string_too_long":
        return f"{context['max_length']} caractères au maximum."
    if kind == "too_long" and context.get("max_length") is not None:
        return f"{context['max_length']} éléments au maximum."
    if kind == "too_short" and context.get("min_length") is not None:
        return f"Au moins {context['min_length']} élément(s)."
    if kind in ("int_parsing", "int_type", "int_from_float"):
        return "Nombre entier attendu."
    if kind in ("date_from_datetime_parsing", "date_parsing", "date_type"):
        return "Date invalide (format AAAA-MM-JJ)."
    if kind in ("enum", "literal_error"):
        return "Valeur non autorisée."
    if kind in ("bool_parsing", "bool_type"):
        return "Vrai ou faux attendu."
    if kind == "string_pattern_mismatch":
        return "Format invalide."
    if kind == "json_invalid":
        return "Le contenu envoyé n'est pas un JSON valide."
    return "Valeur invalide."


async def _handle_api_exception(_: Request, error: ApiException) -> JSONResponse:
    return JSONResponse(error_body(error.detail, error.code), error.status, error.headers)


async def _handle_validation_error(_: Request, error: RequestValidationError) -> JSONResponse:
    # On ne renvoie pas `input` : il recopierait le mot de passe saisi dans la réponse.
    issues = [
        {"loc": list(item["loc"]), "msg": _french_message(item), "type": item["type"]}
        for item in error.errors()
    ]
    return JSONResponse(error_body(issues), 422)


async def _handle_rule_error(_: Request, error: RuleError) -> JSONResponse:
    if error.field:
        return await _handle_api_exception(_, field_error(error.field, error.message))
    return JSONResponse(error_body(error.message, error.code or "rule_violation"), 409)


def register_error_handlers(app: FastAPI) -> None:
    app.add_exception_handler(ApiException, _handle_api_exception)
    app.add_exception_handler(RuleError, _handle_rule_error)
    app.add_exception_handler(RequestValidationError, _handle_validation_error)
