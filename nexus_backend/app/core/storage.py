"""Stockage des fichiers déposés (logos, modèles Word, Word signés, tracés de signature).

- Cloudinary si `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY` et `CLOUDINARY_API_SECRET` sont remplis ;
- sinon, hors production, un dossier local (`STORAGE_DIR`, ignoré par git).

La base ne garde que la référence du fichier et son empreinte (table `files`), jamais le contenu.
"""

import hashlib
import json
import secrets
import time
import urllib.error
import urllib.parse
import urllib.request
import uuid
from dataclasses import dataclass
from pathlib import Path

from app.core.config import settings
from app.core.errors import ApiException

LOCAL = "local"
CLOUDINARY = "cloudinary"


@dataclass(frozen=True)
class SavedFile:
    provider: str
    public_id: str
    # « image » (logos) ou « raw » (Word).
    resource_type: str
    # « upload » (public) ou « authenticated » (accès protégé).
    delivery_type: str
    secure_url: str
    sha256: str


def provider() -> str:
    if settings.cloudinary_configured:
        return CLOUDINARY
    if settings.is_production:
        raise ApiException(
            503, "Le stockage des fichiers n'est pas configuré.", "storage_unavailable"
        )
    return LOCAL


def save(
    content: bytes, *, organisation_id: int, extension: str, resource_type: str, private: bool
) -> SavedFile:
    """Dépose le fichier et renvoie sa référence. `extension` : « .png », « .docx »…"""
    digest = hashlib.sha256(content).hexdigest()
    delivery_type = "authenticated" if private else "upload"
    name = f"{uuid.uuid4().hex}{extension}"
    if provider() == CLOUDINARY:
        return _save_on_cloudinary(content, organisation_id, name, resource_type, delivery_type, digest)

    public_id = f"{organisation_id}/{name}"
    path = _local_path(public_id)
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(content)
    return SavedFile(LOCAL, public_id, resource_type, delivery_type, f"{LOCAL}:{public_id}", digest)


def read_local(public_id: str) -> bytes:
    return _local_path(public_id).read_bytes()


def read(
    *, provider_name: str, public_id: str, resource_type: str, delivery_type: str, mime_type: str
) -> bytes:
    """Contenu d'un fichier déposé, même protégé (modèle Word, Word signé, tracé)."""
    if provider_name == LOCAL:
        try:
            return read_local(public_id)
        except (OSError, ValueError) as error:
            raise ApiException(404, "Ce fichier est introuvable.", "file_not_found") from error
    if not settings.cloudinary_configured:
        raise ApiException(503, "Le stockage des fichiers n'est pas configuré.", "storage_unavailable")
    url = _cloudinary_download_url(public_id, resource_type, delivery_type, mime_type)
    try:
        with urllib.request.urlopen(url, timeout=60) as response:
            return response.read()
    except urllib.error.HTTPError as error:
        if error.code == 404:
            raise ApiException(404, "Ce fichier est introuvable.", "file_not_found") from error
        raise ApiException(502, "Le fichier n'a pas pu être lu. Réessayez.", "storage_failed") from error
    except (urllib.error.URLError, TimeoutError) as error:
        raise ApiException(
            502, "Le fichier n'a pas pu être lu. Réessayez.", "storage_failed"
        ) from error


def discard(saved: SavedFile) -> None:
    """Retire un fichier déposé (signature qui échoue après le dépôt). Sans erreur s'il manque."""
    try:
        if saved.provider == LOCAL:
            _local_path(saved.public_id).unlink(missing_ok=True)
        elif settings.cloudinary_configured:
            _cloudinary_destroy(saved)
    except (OSError, ValueError, urllib.error.URLError, TimeoutError):
        pass


def _local_path(public_id: str) -> Path:
    root = settings.storage_dir.resolve()
    path = (root / public_id).resolve()
    if root not in path.parents:  # jamais en dehors du dossier de stockage
        raise ValueError("Chemin de fichier invalide.")
    return path


# ── Cloudinary (API REST, sans dépendance supplémentaire) ──


def cloudinary_signature(params: dict[str, str], secret: str) -> str:
    """Signature d'un appel signé : paramètres triés, joints par &, suivis du secret (SHA-1)."""
    payload = "&".join(f"{key}={params[key]}" for key in sorted(params))
    return hashlib.sha1((payload + secret).encode("utf-8")).hexdigest()


def _multipart(fields: dict[str, str], content: bytes, filename: str) -> tuple[bytes, str]:
    boundary = secrets.token_hex(16)
    parts = [
        f'--{boundary}\r\nContent-Disposition: form-data; name="{key}"\r\n\r\n{value}\r\n'.encode()
        for key, value in fields.items()
    ]
    parts.append(
        f'--{boundary}\r\nContent-Disposition: form-data; name="file"; filename="{filename}"\r\n'
        "Content-Type: application/octet-stream\r\n\r\n".encode()
        + content
        + b"\r\n"
    )
    parts.append(f"--{boundary}--\r\n".encode())
    return b"".join(parts), f"multipart/form-data; boundary={boundary}"


def _save_on_cloudinary(
    content: bytes,
    organisation_id: int,
    name: str,
    resource_type: str,
    delivery_type: str,
    digest: str,
) -> SavedFile:
    # Un fichier « raw » garde son extension dans son identifiant ; une image non.
    public_id = name if resource_type == "raw" else name.rsplit(".", 1)[0]
    params = {
        "folder": f"nexus/{organisation_id}",
        "public_id": public_id,
        "timestamp": str(int(time.time())),
        "type": delivery_type,
    }
    fields = params | {
        "api_key": settings.cloudinary_api_key,
        "signature": cloudinary_signature(params, settings.cloudinary_api_secret),
    }
    body, content_type = _multipart(fields, content, name)
    url = f"https://api.cloudinary.com/v1_1/{settings.cloudinary_cloud_name}/{resource_type}/upload"
    request = urllib.request.Request(
        url, data=body, method="POST", headers={"Content-Type": content_type}
    )
    try:
        with urllib.request.urlopen(request, timeout=60) as response:
            result = json.load(response)
    except (urllib.error.URLError, TimeoutError, ValueError) as error:
        raise ApiException(
            502, "Le fichier n'a pas pu être enregistré. Réessayez.", "storage_failed"
        ) from error
    return SavedFile(
        CLOUDINARY,
        result["public_id"],  # avec le dossier : « nexus/1/… »
        resource_type,
        result.get("type", delivery_type),
        result["secure_url"],
        digest,
    )


def _signed(params: dict[str, str]) -> dict[str, str]:
    return params | {
        "api_key": settings.cloudinary_api_key,
        "signature": cloudinary_signature(params, settings.cloudinary_api_secret),
    }


def _cloudinary_download_url(
    public_id: str, resource_type: str, delivery_type: str, mime_type: str
) -> str:
    """Lien de téléchargement signé, valable 5 minutes, y compris pour un fichier protégé."""
    now = int(time.time())
    params = {
        "public_id": public_id,
        "type": delivery_type,
        "timestamp": str(now),
        "expires_at": str(now + 300),
    }
    if resource_type == "image":  # une image se télécharge dans un format donné
        params["format"] = mime_type.rsplit("/", 1)[-1].replace("jpeg", "jpg")
    query = urllib.parse.urlencode(_signed(params))
    return (
        f"https://api.cloudinary.com/v1_1/{settings.cloudinary_cloud_name}"
        f"/{resource_type}/download?{query}"
    )


def _cloudinary_destroy(saved: SavedFile) -> None:
    params = {
        "public_id": saved.public_id,
        "type": saved.delivery_type,
        "timestamp": str(int(time.time())),
    }
    body = urllib.parse.urlencode(_signed(params)).encode()
    url = (
        f"https://api.cloudinary.com/v1_1/{settings.cloudinary_cloud_name}"
        f"/{saved.resource_type}/destroy"
    )
    with urllib.request.urlopen(urllib.request.Request(url, data=body, method="POST"), timeout=30):
        pass
