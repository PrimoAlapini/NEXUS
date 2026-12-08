from typing import Any, TypeVar

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import Base

M = TypeVar("M", bound=Base)


def upsert(db: Session, model: type[M], lookup: dict[str, Any], **values: Any) -> M:
    """Retrouve la ligne par `lookup`, ou la crée ; puis lui applique `values`.

    Les valeurs passées dans `create_only` ne sont posées qu'à la création (ex. mot de passe).
    """
    create_only: dict[str, Any] = values.pop("create_only", {})
    instance = db.scalars(select(model).filter_by(**lookup)).one_or_none()
    if instance is None:
        instance = model(**lookup, **create_only)
        db.add(instance)
    for name, value in values.items():
        setattr(instance, name, value)
    db.flush()
    return instance
