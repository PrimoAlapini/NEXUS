"""M : modèles SQLAlchemy (une table = une classe).

Importer ici chaque modèle pour qu'Alembic les voie via `Base.metadata`.
Les modèles seront écrits une fois le schéma de docs/architecture-bdd.md validé.
"""

from app.models.base import Base

__all__ = ["Base"]
