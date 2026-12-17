"""Espace du Super Admin : créer, consulter, désactiver et supprimer les organisations."""

from typing import Annotated

from fastapi import APIRouter, BackgroundTasks, Depends, Path, Request
from sqlalchemy.exc import IntegrityError

from app.core.auth import CurrentAccount, DbSession, client_ip, require_roles
from app.core.errors import ApiException, field_errors
from app.core.mail import send_activation_mail
from app.models.access import Role
from app.models.credentials import issue_token
from app.models.enums import AccountStatus, OrganisationStatus, TokenPurpose
from app.models.journal import log_action
from app.models.organisation import Organisation
from app.models.platform import (
    create_organisation,
    creation_conflicts,
    delete_organisation,
    disable_organisation,
    enable_organisation,
    find_organisation,
    list_organisations,
    overview_of,
)
from app.views.platform import NewOrganisationInput, PlatformOrganisationView

router = APIRouter(prefix="/admin/organisations", tags=["super admin"])

SuperAdmin = Annotated[CurrentAccount, Depends(require_roles(Role.SUPER_ADMIN))]


def _organisation(
    # La vérification du rôle passe d'abord : un autre compte ne peut pas tester les identifiants.
    _: SuperAdmin,
    db: DbSession,
    organisation_id: Annotated[int, Path(ge=1, le=2**63 - 1)],
) -> Organisation:
    organisation = find_organisation(db, organisation_id)
    if organisation is None:
        raise ApiException(
            404, "Cette organisation n'existe pas ou a été supprimée.", "organisation_not_found"
        )
    return organisation


Target = Annotated[Organisation, Depends(_organisation)]


@router.get("")
def index(_: SuperAdmin, db: DbSession) -> list[PlatformOrganisationView]:
    """Toutes les organisations non supprimées, par nom."""
    return [PlatformOrganisationView.of(overview) for overview in list_organisations(db)]


@router.post("", status_code=201)
def create(
    data: NewOrganisationInput,
    request: Request,
    tasks: BackgroundTasks,
    current: SuperAdmin,
    db: DbSession,
) -> PlatformOrganisationView:
    """Crée l'espace et envoie à son SG un lien d'activation."""
    if conflicts := creation_conflicts(db, data.code, data.sg_email):
        raise field_errors(conflicts)
    try:
        organisation, sg, token = create_organisation(
            db, name=data.name, code=data.code, sg_email=data.sg_email, created_by=current.user
        )
    except IntegrityError:
        # Une autre création, au même instant, vient de prendre le code ou l'adresse.
        db.rollback()
        if conflicts := creation_conflicts(db, data.code, data.sg_email):
            raise field_errors(conflicts) from None
        raise

    log_action(
        db,
        "organisation.created",
        actor=current.user,
        ip_address=client_ip(request),
        target=organisation,
        data={"code": organisation.code, "sg_email": sg.email},
    )
    tasks.add_task(send_activation_mail, sg.email, organisation.name, token)
    db.commit()
    return PlatformOrganisationView.of(overview_of(db, organisation))


@router.get("/{organisation_id}")
def show(organisation: Target, db: DbSession) -> PlatformOrganisationView:
    return PlatformOrganisationView.of(overview_of(db, organisation))


@router.post("/{organisation_id}/invitation")
def resend_invitation(
    organisation: Target,
    request: Request,
    tasks: BackgroundTasks,
    current: SuperAdmin,
    db: DbSession,
) -> PlatformOrganisationView:
    """Envoie un nouveau lien d'activation au SG ; le précédent ne fonctionne plus."""
    if organisation.status is OrganisationStatus.DISABLED:
        raise ApiException(
            409,
            "Réactivez l'organisation avant de renvoyer l'invitation.",
            "organisation_disabled",
        )
    sg = overview_of(db, organisation).sg
    if sg is None or sg.status is not AccountStatus.INVITED:
        raise ApiException(
            409, "Le Secrétaire Général a déjà activé son compte.", "already_activated"
        )

    token = issue_token(db, sg, TokenPurpose.ACTIVATION)
    log_action(
        db,
        "organisation.invitation_resent",
        actor=current.user,
        ip_address=client_ip(request),
        target=organisation,
        data={"sg_email": sg.email},
    )
    tasks.add_task(send_activation_mail, sg.email, organisation.name, token)
    db.commit()
    return PlatformOrganisationView.of(overview_of(db, organisation))


@router.post("/{organisation_id}/disable")
def disable(
    organisation: Target, request: Request, current: SuperAdmin, db: DbSession
) -> PlatformOrganisationView:
    """Bloque l'espace et déconnecte ses membres. Sans effet s'il est déjà désactivé."""
    if organisation.status is not OrganisationStatus.DISABLED:
        disable_organisation(db, organisation)
        log_action(
            db,
            "organisation.disabled",
            actor=current.user,
            ip_address=client_ip(request),
            target=organisation,
        )
        db.commit()
    return PlatformOrganisationView.of(overview_of(db, organisation))


@router.post("/{organisation_id}/enable")
def enable(
    organisation: Target, request: Request, current: SuperAdmin, db: DbSession
) -> PlatformOrganisationView:
    """Rouvre l'espace. Sans effet s'il est déjà actif."""
    if organisation.status is not OrganisationStatus.ACTIVE:
        enable_organisation(organisation)
        log_action(
            db,
            "organisation.enabled",
            actor=current.user,
            ip_address=client_ip(request),
            target=organisation,
        )
        db.commit()
    return PlatformOrganisationView.of(overview_of(db, organisation))


@router.delete("/{organisation_id}", status_code=204)
def delete(organisation: Target, request: Request, current: SuperAdmin, db: DbSession) -> None:
    """Suppression logique : l'espace et ses comptes disparaissent, les données restent en base."""
    delete_organisation(db, organisation)
    log_action(
        db,
        "organisation.deleted",
        actor=current.user,
        ip_address=client_ip(request),
        target=organisation,
        data={"name": organisation.name, "code": organisation.code},
    )
    db.commit()
