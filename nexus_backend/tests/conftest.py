"""Tests sur une vraie base PostgreSQL, `nexus_test` : jamais la base de développement.

La migration est annulée puis rejouée au début. Chaque test tourne ensuite dans une transaction
annulée à la fin : les données des seeders sont identiques pour tous.
"""

import os
import shutil
import tempfile
from pathlib import Path

from dotenv import dotenv_values
from sqlalchemy.engine import make_url

ROOT = Path(__file__).resolve().parent.parent

# À faire avant d'importer `app` : la configuration est lue à l'import.
_source = os.getenv("DATABASE_URL") or dotenv_values(ROOT / ".env").get("DATABASE_URL")
if not _source:
    raise RuntimeError("DATABASE_URL est introuvable (variable d'environnement ou fichier .env).")
TEST_URL = make_url(_source).set(database="nexus_test")
os.environ["DATABASE_URL"] = TEST_URL.render_as_string(hide_password=False)
os.environ["APP_ENV"] = "test"
os.environ["SMTP_HOST"] = ""
# Fichiers dans un dossier temporaire, jamais sur Cloudinary.
os.environ["STORAGE_DIR"] = tempfile.mkdtemp(prefix="nexus-tests-")
for _key in ("CLOUDINARY_CLOUD_NAME", "CLOUDINARY_API_KEY", "CLOUDINARY_API_SECRET"):
    os.environ[_key] = ""
# Jamais d'appel à la vraie IA : la fixture `ai_writer` remplace la rédaction.
os.environ["ANTHROPIC_API_KEY"] = ""

import pytest  # noqa: E402
from alembic import command  # noqa: E402
from alembic.config import Config  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402
from sqlalchemy.orm import Session  # noqa: E402

from app.core import mail  # noqa: E402
from app.core.database import engine, get_db  # noqa: E402
from app.main import app  # noqa: E402
from app.seeders.general_models_seeder import seed_general_models  # noqa: E402
from app.seeders.jci_cotonou_etoile_seeder import seed_jci_cotonou_etoile  # noqa: E402
from app.seeders.platform_seeder import seed_platform  # noqa: E402

PASSWORD = "Nexus2026!"
DOMAIN = "jci-cotonou-etoile.test"


@pytest.fixture(scope="session", autouse=True)
def database():
    assert engine.url.database == "nexus_test", "Les tests ne tournent que sur nexus_test."
    config = Config(str(ROOT / "alembic.ini"))
    command.upgrade(config, "head")
    command.downgrade(config, "base")
    command.upgrade(config, "head")
    with Session(engine) as db, db.begin():
        super_admin = seed_platform(db, PASSWORD)
        seed_jci_cotonou_etoile(db, super_admin, PASSWORD)
        seed_general_models(db, super_admin)
    yield
    command.downgrade(config, "base")
    engine.dispose()
    shutil.rmtree(os.environ["STORAGE_DIR"], ignore_errors=True)


@pytest.fixture
def db():
    with engine.connect() as connection:
        transaction = connection.begin()
        # Les commit() du code testé ne valident qu'un point de sauvegarde.
        with Session(
            connection, autoflush=False, expire_on_commit=False, join_transaction_mode="create_savepoint"
        ) as session:
            yield session
        transaction.rollback()


class Client(TestClient):
    """Client HTTP qui joue le rôle du frontend : recopie le cookie CSRF dans l'en-tête."""

    def request(self, method, url, **kwargs):
        if method.upper() not in ("GET", "HEAD", "OPTIONS"):
            headers = dict(kwargs.pop("headers", None) or {})
            headers.setdefault("X-CSRF-Token", self.cookies.get("nexus_csrf") or "")
            kwargs["headers"] = headers
        return super().request(method, url, **kwargs)

    def login(self, name: str, password: str = PASSWORD):
        email = name if "@" in name else f"{name}@{DOMAIN}"
        return self.post("/api/auth/login", json={"email": email, "password": password})


@pytest.fixture
def new_client(db):
    """Fabrique de navigateurs indépendants (chacun ses cookies), jeton CSRF déjà demandé."""

    def override():
        # Comme en vrai : chaque requête repart d'une session vide, et annule ce qui n'est pas validé.
        db.expire_all()
        try:
            yield db
        finally:
            db.rollback()

    app.dependency_overrides[get_db] = override

    def build(ip: str = "127.0.0.1") -> Client:
        client = Client(app, client=(ip, 50000))
        assert client.get("/api/auth/csrf").status_code == 204
        return client

    yield build
    app.dependency_overrides.clear()


@pytest.fixture
def client(new_client):
    return new_client()


@pytest.fixture
def mails(monkeypatch):
    """E-mails « envoyés » pendant le test : (destinataire, objet, texte)."""
    sent: list[tuple[str, str, str]] = []
    monkeypatch.setattr(mail, "send_mail", lambda to, subject, body: sent.append((to, subject, body)))
    return sent


@pytest.fixture(autouse=True)
def ai_writer(monkeypatch):
    """Rédaction par IA simulée : chaque rubrique reçoit « <prefix> <code>. ». Les appels sont
    gardés dans `calls` (système, message, schéma) ; `reply` remplace la réponse, `error` simule
    une panne. `original` est la vraie fonction (jamais appelée avec une clé dans les tests)."""
    from app.core import ai

    class Writer:
        def __init__(self):
            self.calls: list[tuple[str, str, dict]] = []
            self.reply = None
            self.error: str | None = None
            self.prefix = "Texte de"
            self.original = ai.write_json

        def __call__(self, system, prompt, schema):
            self.calls.append((system, prompt, schema))
            if self.error:
                raise ai.AiUnavailable(self.error)
            if self.reply is not None:
                return self.reply
            return {code: f"{self.prefix} {code}." for code in schema["required"]}

    writer = Writer()
    monkeypatch.setattr(ai, "write_json", writer)
    return writer
