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


def field_error(field: str, message: str) -> ApiException:
    """Erreur métier rattachée à un champ : même format qu'une 422 de validation."""
    return field_errors({field: message})


def field_errors(messages: dict[str, str]) -> ApiException:
    return ApiException(
        422,
        [
            {"loc": ["body", field], "msg": message, "type": "business_rule"}
            for field, message in messages.items()
        ],
    )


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


def register_error_handlers(app: FastAPI) -> None:
    app.add_exception_handler(ApiException, _handle_api_exception)
    app.add_exception_handler(RequestValidationError, _handle_validation_error)
