"""Lance tous les seeders dans une seule transaction : `python -m app.seeders`."""

import os
import sys

from app.core.config import settings
from app.core.database import SessionLocal
from app.seeders.general_models_seeder import seed_general_models
from app.seeders.jci_cotonou_etoile_seeder import seed_jci_cotonou_etoile
from app.seeders.platform_seeder import seed_platform

# Mot de passe de tous les comptes actifs créés (10 caractères, lettres et chiffre).
DEFAULT_PASSWORD = "Nexus2026!"


def main() -> None:
    if settings.environment == "production":
        sys.exit("Seeders refusés en production (APP_ENV=production).")

    password = os.getenv("SEED_PASSWORD", DEFAULT_PASSWORD)

    with SessionLocal() as db, db.begin():
        super_admin = seed_platform(db, password)
        organisation = seed_jci_cotonou_etoile(db, super_admin, password)
        models = seed_general_models(db, super_admin)

    print(f"Seeders appliqués : Super Admin {super_admin.email}, organisation {organisation.name}.")
    print(f"Modèles généraux publiés : {', '.join(models) if models else 'aucun (déjà en base)'}.")
    print("Mot de passe des comptes actifs : celui de SEED_PASSWORD, sinon le mot de passe par défaut.")


if __name__ == "__main__":
    main()
