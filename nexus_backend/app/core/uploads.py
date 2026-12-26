"""Réception d'un fichier envoyé tel quel dans le corps de la requête (pas de formulaire multipart).

Le frontend envoie le fichier avec son type (`Content-Type`) et son nom encodé dans `X-File-Name`.
"""

from dataclasses import dataclass
from urllib.parse import unquote

from fastapi import Request

from app.core.errors import ApiException


@dataclass(frozen=True)
class ReceivedFile:
    content: bytes
    filename: str


def _too_large(limit: int) -> ApiException:
    size = f"{limit // 1024} Ko" if limit < 1024 * 1024 else f"{limit // (1024 * 1024)} Mo"
    return ApiException(413, f"Fichier trop volumineux : {size} au maximum.", "file_too_large")


def file_body(limit: int):
    """Dépendance FastAPI : lit le corps sans dépasser `limit` octets."""

    async def read(request: Request) -> ReceivedFile:
        declared = request.headers.get("content-length", "")
        if declared.isdecimal() and int(declared) > limit:
            raise _too_large(limit)
        chunks, size = [], 0
        async for chunk in request.stream():
            size += len(chunk)
            if size > limit:
                raise _too_large(limit)
            chunks.append(chunk)
        if size == 0:
            raise ApiException(422, "Le fichier est vide.", "file_empty")
        name = unquote(request.headers.get("x-file-name", "")).strip()
        name = "".join(c for c in name if c.isprintable() and c not in '/\\')[-255:]
        return ReceivedFile(b"".join(chunks), name or "fichier")

    return read
