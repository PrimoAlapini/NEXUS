"""Espace du Super Admin : les organisations clientes."""

from datetime import datetime
from typing import Annotated

from pydantic import AfterValidator, StringConstraints

from app.models.enums import AccountStatus, DocumentType
from app.models.general_model import GeneralModel
from app.models.platform import OrganisationOverview, PlatformStatus
from app.views.base import Email, View, check_printable


def _check_code(value: str) -> str:
    if not (3 <= len(value) <= 12 and value.isascii() and value.isalnum()):
        raise ValueError("De 3 à 12 lettres sans accent ou chiffres, sans espace.")
    return value


OrganisationName = Annotated[
    str,
    StringConstraints(strip_whitespace=True, min_length=1, max_length=150),
    AfterValidator(check_printable),
]
# La base accepte de 2 à 20 caractères ; on est plus strict à la création.
OrganisationCode = Annotated[
    str,
    StringConstraints(strip_whitespace=True, to_upper=True, min_length=1),
    AfterValidator(_check_code),
]


class NewOrganisationInput(View):
    name: OrganisationName
    code: OrganisationCode
    sg_email: Email


class SgView(View):
    # Null tant que le compte n'est pas activé.
    name: str | None
    email: str
    status: AccountStatus
    # Dernier lien d'activation envoyé ; null s'il n'y en a jamais eu.
    invited_at: datetime | None
    invitation_expires_at: datetime | None


class PlatformOrganisationView(View):
    id: int
    name: str
    code: str
    status: PlatformStatus
    onboarding_completed: bool
    sg: SgView | None
    members: int
    signed_documents: int
    created_at: datetime

    @classmethod
    def of(cls, overview: OrganisationOverview) -> "PlatformOrganisationView":
        organisation, sg, invitation = overview.organisation, overview.sg, overview.invitation
        return cls(
            id=organisation.id,
            name=organisation.name,
            code=organisation.code,
            status=overview.status,
            onboarding_completed=organisation.onboarding_completed_at is not None,
            sg=SgView(
                name=" ".join(filter(None, [sg.first_name, sg.last_name])) or None,
                email=sg.email,
                status=sg.status,
                invited_at=invitation.created_at if invitation else None,
                invitation_expires_at=invitation.expires_at if invitation else None,
            )
            if sg
            else None,
            members=overview.members,
            signed_documents=overview.signed_documents,
            created_at=organisation.created_at,
        )


# ── Modèles généraux (lot 8) ──


class ModelSectionView(View):
    code: str
    numbering: str
    title: str
    required: bool


class ModelQuestionView(View):
    code: str
    text: str
    answer_type: str
    required: bool


class GeneralModelView(View):
    """Une version d'un modèle général."""

    id: int
    document_type: DocumentType
    version: int
    title: str
    file_name: str
    # `model_version` écrit dans le fichier YAML.
    model_version: int | None
    is_active: bool
    # Utilisée par au moins un document : elle ne peut plus être supprimée.
    in_use: bool
    sections: int
    questions: int
    created_at: datetime

    @classmethod
    def of(cls, model: GeneralModel, *, in_use: bool) -> "GeneralModelView":
        definition = model.definition
        return cls(
            id=model.id,
            document_type=model.document_type,
            version=model.version,
            title=model.title,
            file_name=model.file_name,
            model_version=definition.get("model_version"),
            is_active=model.is_active,
            in_use=in_use,
            sections=len(definition["sections"]),
            questions=len(definition["questions"]),
            created_at=model.created_at,
        )


class GeneralModelDetail(GeneralModelView):
    """Une version, avec son YAML et le détail lu : rubriques et questions (ou champs)."""

    source: str
    section_list: list[ModelSectionView]
    question_list: list[ModelQuestionView]
    fixed_text: str | None

    @classmethod
    def detail(cls, model: GeneralModel, *, in_use: bool) -> "GeneralModelDetail":
        definition = model.definition
        return cls(
            **GeneralModelView.of(model, in_use=in_use).model_dump(),
            source=model.source,
            section_list=[
                ModelSectionView(code=s["code"], numbering=s["numbering"], title=s["title"], required=s["required"])
                for s in definition["sections"]
            ],
            question_list=[
                ModelQuestionView(code=q["code"], text=q["text"], answer_type=q["answer_type"], required=q["required"])
                for q in definition["questions"]
            ],
            fixed_text=(definition.get("fixed_text") or {}).get("text"),
        )
