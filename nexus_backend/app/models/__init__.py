"""M : modèles SQLAlchemy (une table = une classe).

Chaque modèle est importé ici pour qu'Alembic le voie via `Base.metadata`.
"""

from app.models.audit import AuditLog
from app.models.base import Base
from app.models.document import (
    Document,
    DocumentAnswer,
    DocumentSection,
    DocumentVersion,
    Review,
    Signature,
)
from app.models.file import StoredFile
from app.models.general_model import GeneralModel
from app.models.mandate import Commission, Mandate, MeetingType, ProjectLeadAssignment
from app.models.organisation import Organisation
from app.models.reference import ReferenceCounter
from app.models.template import DocumentTemplate
from app.models.user import User, UserSession, UserToken

__all__ = [
    "AuditLog",
    "Base",
    "Commission",
    "Document",
    "DocumentAnswer",
    "DocumentSection",
    "DocumentTemplate",
    "DocumentVersion",
    "GeneralModel",
    "Mandate",
    "MeetingType",
    "Organisation",
    "ProjectLeadAssignment",
    "ReferenceCounter",
    "Review",
    "Signature",
    "StoredFile",
    "User",
    "UserSession",
    "UserToken",
]
