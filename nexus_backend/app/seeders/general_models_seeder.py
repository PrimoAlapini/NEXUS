"""Modèles généraux de départ : les fichiers YAML de `app/seeders/general_models/`.

Un type qui a déjà un modèle en base n'est pas touché : les versions publiées ensuite par le
Super Admin ne sont jamais écrasées.
"""

from pathlib import Path

from sqlalchemy.orm import Session

from app.models.general_models import active_model, parse_model, publish_model
from app.models.user import User

FOLDER = Path(__file__).resolve().parent / "general_models"


def seed_general_models(db: Session, super_admin: User | None = None) -> list[str]:
    """Publie chaque fichier dont le type n'a pas encore de modèle. Rend les fichiers publiés."""
    published = []
    for path in sorted(FOLDER.glob("*.yaml")):
        source = path.read_text(encoding="utf-8")
        document_type, _ = parse_model(source)  # un fichier abîmé arrête les seeders
        if active_model(db, document_type) is not None:
            continue
        publish_model(db, source, file_name=path.name, created_by_id=super_admin.id if super_admin else None)
        published.append(path.name)
    return published
