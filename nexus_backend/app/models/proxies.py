"""Procuration (lots 7 et 8) : un Word produit à partir du modèle général PRO et du gabarit PRO
de l'organisation, jamais enregistré comme document.

Le formulaire suit les champs (`fields`) du modèle ; le texte fixe (`fixed_text`) est écrit dans
`{{corps}}`. Chaque champ remplit la balise du même nom dans le gabarit (ex.
`{{beneficiaire_nom}}`) ; un champ dont le gabarit n'a pas la balise est ajouté dans `{{corps}}`,
avant le texte fixe, pour ne rien perdre.

Seul le journal garde une trace de la génération (`proxy.generated`). Le document se signe à la
main : NEXUS n'y appose ni signature, ni référence, ni code de vérification.
"""

import re
from datetime import UTC, datetime
from typing import Any

from sqlalchemy.orm import Session

from app.core import storage
from app.core.errors import ApiException, field_errors
from app.models.access import Access, Role
from app.models.answers import clean_answer, day_label, problems, shown
from app.models.configuration import active_mandate
from app.models.enums import DocumentType
from app.models.file import StoredFile
from app.models.general_model import GeneralModel
from app.models.general_models import active_model
from app.models.organisation import Organisation
from app.models.signing import full_name
from app.models.templates import active_templates
from app.models.user import User
from app.models.word import Section, WordContent, WordError, render, tags_in

_PLACEHOLDER = re.compile(r"\{(?:meta\.)?([a-z][a-z0-9_]*)\}")


def proxy_model(db: Session) -> GeneralModel:
    model = active_model(db, DocumentType.PRO)
    if model is None:
        raise ApiException(
            409,
            "Aucun modèle de procuration n'est encore publié. Prévenez l'administrateur de NEXUS.",
            "model_missing",
        )
    return model


def giver_role(organisation: Organisation, access: Access) -> str:
    if access.commissions:
        names = ", ".join(commission.name for commission in access.commissions)
        return f"{organisation.commission_head_label} · {names}"[:150]
    if Role.PROJECT_LEAD in access.roles:
        return "Directeur de projet"
    return "Membre"


def generate_proxy(
    db: Session, giver: User, access: Access, raw: dict[str, Any]
) -> tuple[bytes, dict[str, str]]:
    """Le Word de la procuration et les valeurs écrites. Rien n'est enregistré, hors journal."""
    organisation = db.get(Organisation, giver.organisation_id)
    assert organisation is not None
    if organisation.onboarding_completed_at is None:
        raise ApiException(
            409,
            "La configuration de l'espace n'est pas terminée : le secrétariat doit la finir d'abord.",
            "onboarding_incomplete",
        )
    model = proxy_model(db)
    template = active_templates(db, organisation.id).get(DocumentType.PRO)
    if template is None:
        raise ApiException(
            409,
            "Aucun gabarit Word n'est configuré pour la procuration. Prévenez le secrétariat.",
            "template_missing",
        )

    questions = model.definition["questions"]
    known = {question["code"] for question in questions}
    unknown = {f"values.{code}": "Ce champ n'existe pas dans le modèle." for code in raw if code not in known}
    if unknown:
        raise field_errors(unknown)
    answers = {}
    for question in questions:
        value = clean_answer(question, raw.get(question["code"]), f"values.{question['code']}")
        if value is not None:
            answers[question["code"]] = value
    if missing := problems(questions, answers):
        raise field_errors({f"values.{field.split('.', 1)[1]}": message for field, message in missing.items()})

    today = datetime.now(UTC).date()
    values = {
        "organisation": organisation.name,
        "organisation_coordonnees": "",
        "mandant": full_name(giver),
        "mandant_nom": giver.last_name or "",
        "mandant_prenoms": giver.first_name or "",
        "fonction": giver_role(organisation, access),
        "date": day_label(today),
    }
    values |= {question["code"]: shown(question, answers.get(question["code"])) for question in questions}

    file = db.get(StoredFile, template.file_id)
    assert file is not None
    content = storage.read(
        provider_name=file.provider,
        public_id=file.public_id,
        resource_type=file.resource_type,
        delivery_type=file.delivery_type,
        mime_type=file.mime_type,
    )
    placed = tags_in(content)
    fixed = _PLACEHOLDER.sub(lambda m: values.get(m.group(1), m.group(0)), model.definition["fixed_text"]["text"])
    lines = [
        f"{question['text']} {values[question['code']]}"
        for question in questions
        if values[question["code"]] and question["code"] not in placed
    ]
    sections = [Section("", "\n".join(lines))] if lines else []
    sections.append(Section("", fixed))
    mandate = active_mandate(db, organisation.id)
    try:
        word = render(
            content,
            WordContent(
                title="Procuration",
                organisation=organisation.name,
                mandate=mandate.name if mandate else "",
                commission="",
                version=None,
                sections=sections,
                extra=values,
            ),
        )
    except WordError as error:
        raise ApiException(409, f"{error} Prévenez le secrétariat (gabarit Word).", "template_invalid") from error
    return word, values
