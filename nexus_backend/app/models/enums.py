"""Valeurs énumérées stockées en base (types ENUM PostgreSQL)."""

from enum import StrEnum


class OrganisationStatus(StrEnum):
    ACTIVE = "active"
    DISABLED = "disabled"


class AccountStatus(StrEnum):
    INVITED = "invited"
    ACTIVE = "active"
    DISABLED = "disabled"


class TokenPurpose(StrEnum):
    ACTIVATION = "activation"
    PASSWORD_RESET = "password_reset"


class DocumentType(StrEnum):
    DPJ = "DPJ"  # Document de projet
    RMC = "RMC"  # Rapport mensuel de commission
    RPJ = "RPJ"  # Rapport (bilan) de projet
    PRO = "PRO"  # Procuration : modèle seulement, jamais enregistrée comme document


class DocumentStatus(StrEnum):
    DRAFT = "draft"
    READY = "ready"
    SUBMITTED = "submitted"
    TO_CORRECT = "to_correct"
    ARCHIVED = "archived"


class AnswerType(StrEnum):
    SHORT = "short"
    LONG = "long"
    NUMBER = "number"
    DATE = "date"


class ReviewDecision(StrEnum):
    ARCHIVED = "archived"
    CORRECTION_REQUESTED = "correction_requested"
