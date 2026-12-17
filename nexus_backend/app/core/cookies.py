"""Cookies de session et CSRF (voir docs/contrat-api.md)."""

from fastapi import Response

from app.core.config import settings

SESSION_COOKIE = "nexus_session"
CSRF_COOKIE = "nexus_csrf"
CSRF_HEADER = "X-CSRF-Token"

_MAX_AGE = settings.session_days * 24 * 3600


def set_csrf_cookie(response: Response, token: str) -> None:
    """Lisible par JavaScript : le frontend recopie sa valeur dans l'en-tête X-CSRF-Token."""
    response.set_cookie(
        CSRF_COOKIE, token, max_age=_MAX_AGE, secure=settings.cookie_secure, samesite="lax"
    )


def set_session_cookies(response: Response, session_token: str, csrf_token: str) -> None:
    response.set_cookie(
        SESSION_COOKIE,
        session_token,
        max_age=_MAX_AGE,
        httponly=True,
        secure=settings.cookie_secure,
        samesite="lax",
    )
    set_csrf_cookie(response, csrf_token)


def clear_session_cookies(response: Response) -> None:
    for name in (SESSION_COOKIE, CSRF_COOKIE):
        response.delete_cookie(
            name, secure=settings.cookie_secure, httponly=name == SESSION_COOKIE, samesite="lax"
        )
