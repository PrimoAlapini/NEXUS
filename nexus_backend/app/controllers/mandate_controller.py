"""Mandats de l'organisation et commissions de chaque mandat."""

from typing import Annotated

from fastapi import APIRouter, Depends, Path, Request

from app.core.auth import Current, CurrentAccount, DbSession, client_ip, require_roles
from app.core.errors import ApiException
from app.models.access import Role
from app.models.configuration import (
    activate_mandate,
    create_mandate,
    find_mandate,
    list_commissions,
    list_mandates,
    save_commissions,
    update_mandate,
)
from app.models.journal import log_action
from app.models.mandate import Mandate
from app.views.configuration import CommissionsInput, CommissionView, MandateInput, MandateView

router = APIRouter(prefix="/mandates", tags=["mandats"])

Secretariat = Annotated[CurrentAccount, Depends(require_roles(Role.ORG_ADMIN))]
MandateId = Annotated[int, Path(ge=1, le=2**63 - 1)]


def _mandate(current: Current, db: DbSession, mandate_id: MandateId) -> Mandate:
    """Un mandat de l'organisation du compte : celui d'une autre organisation est « introuvable »."""
    mandate = find_mandate(db, current.organisation_id, mandate_id)
    if mandate is None:
        raise ApiException(404, "Ce mandat n'existe pas.", "mandate_not_found")
    return mandate


Target = Annotated[Mandate, Depends(_mandate)]


def _view(db: DbSession, mandate: Mandate) -> MandateView:
    return MandateView.of(mandate, len(list_commissions(db, mandate)))


@router.get("")
def index(current: Current, db: DbSession) -> list[MandateView]:
    """Du plus récent au plus ancien. Lisible par tous les membres."""
    return [MandateView.of(m, count) for m, count in list_mandates(db, current.organisation_id)]


@router.post("", status_code=201)
def create(data: MandateInput, request: Request, current: Secretariat, db: DbSession) -> MandateView:
    """Le premier mandat de l'organisation devient actif ; les suivants non."""
    mandate = create_mandate(db, current.organisation_id, data.name, data.start_date, data.end_date)
    log_action(db, "mandate.created", actor=current.user, ip_address=client_ip(request), data={"mandate_id": mandate.id, "name": mandate.name})
    db.commit()
    return _view(db, mandate)


@router.put("/{mandate_id}")
def update(
    mandate: Target, data: MandateInput, request: Request, current: Secretariat, db: DbSession
) -> MandateView:
    update_mandate(db, mandate, data.name, data.start_date, data.end_date)
    log_action(db, "mandate.updated", actor=current.user, ip_address=client_ip(request), data={"mandate_id": mandate.id, "name": mandate.name})
    db.commit()
    return _view(db, mandate)


@router.post("/{mandate_id}/activate")
def activate(mandate: Target, request: Request, current: Secretariat, db: DbSession) -> MandateView:
    """Devient le mandat actif (l'ancien ne l'est plus) : les rôles des membres suivent."""
    if not mandate.is_active:
        activate_mandate(db, mandate)
        log_action(db, "mandate.activated", actor=current.user, ip_address=client_ip(request), data={"mandate_id": mandate.id, "name": mandate.name})
        db.commit()
    return _view(db, mandate)


@router.get("/{mandate_id}/commissions")
def commissions(mandate: Target, db: DbSession) -> list[CommissionView]:
    return [CommissionView.model_validate(c) for c in list_commissions(db, mandate)]


@router.put("/{mandate_id}/commissions")
def update_commissions(
    mandate: Target, data: CommissionsInput, request: Request, current: Secretariat, db: DbSession
) -> list[CommissionView]:
    """Remplace la liste, dans l'ordre reçu. Une commission sans `id` est créée ; une commission
    absente est supprimée, sauf si elle a des documents (409 `commission_in_use`)."""
    save_commissions(db, mandate, [(c.id, c.name) for c in data.commissions])
    log_action(db, "mandate.commissions_updated", actor=current.user, ip_address=client_ip(request), data={"mandate_id": mandate.id, "count": len(data.commissions)})
    db.commit()
    return [CommissionView.model_validate(c) for c in list_commissions(db, mandate)]
