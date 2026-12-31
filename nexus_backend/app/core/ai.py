"""Appel à l'IA d'Anthropic pour rédiger les brouillons (décision D9).

Une seule fonction, `write_json` : un message, une réponse JSON conforme au schéma donné.
Les tests la remplacent : ils n'appellent jamais la vraie API (voir tests/conftest.py).

Si le modèle refuse la demande, l'API la relance d'elle-même sur le modèle de repli recommandé
par Anthropic (`fallbacks: "default"`).
"""

import json
import logging
from typing import Any

import anthropic

from app.core.config import settings

logger = logging.getLogger("nexus.ai")

_FALLBACK_BETA = "server-side-fallback-2026-07-01"


class AiUnavailable(Exception):
    """La rédaction n'a pas abouti. `reason` : not_configured, unavailable, refused, incomplete."""

    def __init__(self, reason: str) -> None:
        super().__init__(reason)
        self.reason = reason


def write_json(system: str, prompt: str, schema: dict[str, Any]) -> dict[str, Any]:
    if not settings.anthropic_api_key:
        raise AiUnavailable("not_configured")
    client = anthropic.Anthropic(
        api_key=settings.anthropic_api_key, timeout=settings.anthropic_timeout, max_retries=2
    )
    try:
        response = client.beta.messages.create(
            model=settings.anthropic_model,
            max_tokens=16_000,
            betas=[_FALLBACK_BETA],
            fallbacks="default",
            system=system,
            messages=[{"role": "user", "content": prompt}],
            output_config={
                "effort": settings.anthropic_effort,
                "format": {"type": "json_schema", "schema": schema},
            },
        )
    except anthropic.AuthenticationError as error:
        logger.error("Clé Anthropic refusée : %s", error)
        raise AiUnavailable("not_configured") from error
    except (anthropic.APIStatusError, anthropic.APIConnectionError) as error:
        logger.warning("Rédaction par IA impossible : %s", error)
        raise AiUnavailable("unavailable") from error

    if response.stop_reason == "refusal":
        raise AiUnavailable("refused")
    if response.stop_reason != "end_turn":  # max_tokens, schema_enforcement_failed…
        logger.warning("Rédaction par IA interrompue : %s", response.stop_reason)
        raise AiUnavailable("incomplete")
    text = next((block.text for block in reversed(response.content) if block.type == "text"), "")
    try:
        data = json.loads(text)
    except json.JSONDecodeError as error:
        raise AiUnavailable("incomplete") from error
    if not isinstance(data, dict):
        raise AiUnavailable("incomplete")
    return data
