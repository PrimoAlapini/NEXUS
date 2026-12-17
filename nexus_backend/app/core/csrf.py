"""Protection CSRF en « double cookie » sur toutes les requêtes qui modifient des données.

Le cookie `nexus_csrf` et l'en-tête `X-CSRF-Token` doivent porter la même valeur : un autre site
peut faire envoyer nos cookies, mais ne peut pas les lire pour remplir l'en-tête.
Pour une requête avec session, `app/core/auth.py` vérifie aussi que le jeton est celui de la session.
"""

import hmac

from fastapi import Request
from fastapi.responses import JSONResponse
from starlette.types import ASGIApp, Receive, Scope, Send

from app.core.cookies import CSRF_COOKIE, CSRF_HEADER
from app.core.errors import ApiException, error_body

SAFE_METHODS = {"GET", "HEAD", "OPTIONS"}
CSRF_CODE = "csrf_invalid"
CSRF_MESSAGE = "Votre page a expiré. Rechargez-la puis réessayez."


def csrf_error() -> ApiException:
    return ApiException(403, CSRF_MESSAGE, CSRF_CODE)


def same_token(left: str, right: str) -> bool:
    return hmac.compare_digest(left.encode("utf-8"), right.encode("utf-8"))


class CsrfMiddleware:
    def __init__(self, app: ASGIApp) -> None:
        self.app = app

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] == "http" and scope["method"] not in SAFE_METHODS:
            request = Request(scope)
            cookie = request.cookies.get(CSRF_COOKIE, "")
            header = request.headers.get(CSRF_HEADER, "")
            if not cookie or not same_token(cookie, header):
                response = JSONResponse(error_body(CSRF_MESSAGE, CSRF_CODE), 403)
                await response(scope, receive, send)
                return
        await self.app(scope, receive, send)
