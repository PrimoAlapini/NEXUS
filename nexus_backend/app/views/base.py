"""Base des schémas : `first_name` en Python, `firstName` en JSON (comme dans le frontend)."""

import re
from typing import Annotated

from pydantic import AfterValidator, BaseModel, ConfigDict, StringConstraints
from pydantic.alias_generators import to_camel

_EMAIL = re.compile(r"[^\s@]+@[^\s@]+\.[^\s@]+")


class View(BaseModel):
    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True, from_attributes=True)


def _check_printable(value: str) -> str:
    # PostgreSQL refuse le caractère nul, et un retour à la ligne n'a rien à faire dans un nom.
    if not value.isprintable():
        raise ValueError("Ce texte contient un caractère non autorisé.")
    return value


def _check_email(value: str) -> str:
    if not value.isprintable() or not _EMAIL.fullmatch(value):
        raise ValueError("Adresse e-mail invalide.")
    return value


Email = Annotated[
    str,
    StringConstraints(strip_whitespace=True, to_lower=True, min_length=1, max_length=254),
    AfterValidator(_check_email),
]
Name = Annotated[
    str,
    StringConstraints(strip_whitespace=True, min_length=1, max_length=100),
    AfterValidator(_check_printable),
]
