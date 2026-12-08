"""Organisation « JCI Cotonou Etoile », celle d'après laquelle le frontend a été construit.

Reprend les profils de démo du frontend (`nexus_frontend/src/shared/demo/data.ts`,
`features/members/demo.ts`, `features/configuration/demo.ts`) et ses 9 commissions.
"""

from datetime import UTC, date, datetime

from sqlalchemy.orm import Session

from app.core.security import hash_password
from app.models import Commission, Mandate, MeetingType, Organisation, ProjectLeadAssignment, User
from app.models.enums import AccountStatus, OrganisationStatus
from app.seeders.helpers import upsert

ORGANISATION_CODE = "JCICE"
EMAIL_DOMAIN = "jci-cotonou-etoile.test"

# Les 9 commissions, dans l'ordre d'affichage du frontend.
COMMISSIONS = [
    "Affaires et Entrepreneuriat",
    "Communication et Marketing",
    "Croissance et Développement",
    "Finances",
    "Formation",
    "Management",
    "Projets et Thème Principal",
    "Relations Extérieures",
    "Secrétariat",
]

MEETING_TYPES = ["Assemblée des membres", "Conseil de coordination"]

# (prénom, nom, identifiant e-mail, statut, SG ?)
MEMBERS = [
    ("Camille", "Renaud", "camille", AccountStatus.ACTIVE, True),
    ("Yanis", "Martin", "yanis", AccountStatus.ACTIVE, False),
    ("Lina", "Moreau", "lina", AccountStatus.ACTIVE, False),
    ("Maya", "Faure", "maya", AccountStatus.ACTIVE, False),
    ("Louise", "Petit", "louise", AccountStatus.INVITED, False),
    ("Hugo", "Lambert", "hugo", AccountStatus.DISABLED, False),
]

# Mandat actif : officier de chaque commission (comme dans le frontend : Yanis tient deux commissions).
OFFICERS = {
    "Communication et Marketing": "yanis",
    "Relations Extérieures": "yanis",
}

# Directeurs de projet du mandat actif : le SG et Lina.
PROJECT_LEADS = ["camille", "lina"]


def seed_jci_cotonou_etoile(db: Session, super_admin: User, password: str) -> Organisation:
    now = datetime.now(UTC)

    organisation = upsert(
        db,
        Organisation,
        {"code": ORGANISATION_CODE, "deleted_at": None},
        name="JCI Cotonou Etoile",
        status=OrganisationStatus.ACTIVE,
        currency="XOF",
        commission_label="Commission",
        commission_head_label="Responsable",
        validator_label="Secrétariat général",
        created_by_id=super_admin.id,
        onboarding_completed_at=now,
    )

    users = _seed_members(db, organisation, super_admin, password, now)
    _seed_meeting_types(db, organisation)

    # L'ancien mandat d'abord (inactif), pour ne jamais avoir deux mandats actifs, même un instant.
    upsert(
        db,
        Mandate,
        {"organisation_id": organisation.id, "name": "2025"},
        start_date=date(2025, 1, 1),
        end_date=date(2025, 12, 31),
        is_active=False,
    )
    active = upsert(
        db,
        Mandate,
        {"organisation_id": organisation.id, "name": "2026"},
        start_date=date(2026, 1, 1),
        end_date=date(2026, 12, 31),
        is_active=True,
    )

    for position, name in enumerate(COMMISSIONS, start=1):
        officer = users.get(OFFICERS.get(name, ""))
        upsert(
            db,
            Commission,
            {"mandate_id": active.id, "name": name},
            position=position,
            officer_id=officer.id if officer else None,
        )

    for login in PROJECT_LEADS:
        upsert(db, ProjectLeadAssignment, {"mandate_id": active.id, "user_id": users[login].id})

    return organisation


def _seed_members(
    db: Session, organisation: Organisation, super_admin: User, password: str, now: datetime
) -> dict[str, User]:
    users: dict[str, User] = {}
    secretary_general: User | None = None

    for first_name, last_name, login, status, is_sg in MEMBERS:
        invited = status is AccountStatus.INVITED
        user = upsert(
            db,
            User,
            {"email": f"{login}@{EMAIL_DOMAIN}", "deleted_at": None},
            organisation_id=organisation.id,
            # Un compte invité n'a ni nom ni mot de passe : il les choisit à l'activation.
            first_name=None if invited else first_name,
            last_name=None if invited else last_name,
            status=status,
            is_super_admin=False,
            is_org_admin=is_sg,
            invited_by_id=super_admin.id if is_sg else (secretary_general.id if secretary_general else None),
            create_only={
                "password_hash": None if invited else hash_password(password),
                "activated_at": None if invited else now,
            },
        )
        if is_sg:
            secretary_general = user
        users[login] = user

    return users


def _seed_meeting_types(db: Session, organisation: Organisation) -> None:
    for position, name in enumerate(MEETING_TYPES, start=1):
        upsert(db, MeetingType, {"organisation_id": organisation.id, "name": name}, position=position)
