"""Dépendances FastAPI : qui appelle, et en a-t-il le droit ?

    @router.get("/members")
    def members(current: Annotated[CurrentAccount, Depends(require_roles(Role.ORG_ADMIN))]): ...

Toute lecture de données d'une organisation doit être filtrée par `current.organisation_id`.
"""

import ipaddress
from collections.abc import Callable
from dataclasses import dataclass
from typing import Annotated

from fastapi import Depends, Request, Response
from sqlalchemy.orm import Session

from app.core.cookies import CSRF_HEADER, SESSION_COOKIE, set_session_cookies
from app.core.csrf import SAFE_METHODS, csrf_error, same_token
from app.core.database import get_db
from app.core.errors import ApiException
from app.models.access import Access, Role, access_of, is_blocked
from app.models.credentials import close_user_sessions, find_session, renew_session
from app.models.user import User, UserSession

DbSession = Annotated[Session, Depends(get_db)]


def unauthenticated() -> ApiException:
    return ApiException(401, "Connectez-vous pour continuer.", "unauthenticated")


def forbidden() -> ApiException:
    return ApiException(403, "Vous n'avez pas les droits nécessaires.", "forbidden")


@dataclass(frozen=True)
class CurrentAccount:
    user: User
    session: UserSession
    access: Access

    @property
    def organisation_id(self) -> int:
        """Organisation du compte. Refusé au Super Admin, qui n'en a pas."""
        if self.user.organisation_id is None:
            raise forbidden()
        return self.user.organisation_id


def client_ip(request: Request) -> str | None:
    try:
        return str(ipaddress.ip_address(request.client.host)) if request.client else None
    except ValueError:
        return None


def current_account(request: Request, response: Response, db: DbSession) -> CurrentAccount:
    token = request.cookies.get(SESSION_COOKIE)
    found = find_session(db, token) if token else None
    if token is None or found is None:
        raise unauthenticated()

    session, user = found
    if is_blocked(user):
        close_user_sessions(db, user.id)
        db.commit()
        raise unauthenticated()

    # Le middleware a déjà comparé le cookie et l'en-tête ; ici, on le rattache à la session.
    if request.method not in SAFE_METHODS and not same_token(
        session.csrf_token, request.headers.get(CSRF_HEADER, "")
    ):
        raise csrf_error()

    if renew_session(session):
        db.commit()
        set_session_cookies(response, token, session.csrf_token)

    return CurrentAccount(user, session, access_of(db, user))


Current = Annotated[CurrentAccount, Depends(current_account)]


def require_roles(*roles: Role) -> Callable[[CurrentAccount], CurrentAccount]:
    """Exige au moins un de ces rôles."""

    def check(current: Current) -> CurrentAccount:
        if not set(roles) & set(current.access.roles):
            raise forbidden()
        return current

    return check
