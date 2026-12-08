# NEXUS : backend

API FastAPI, en structure MVC, avec une base PostgreSQL.

```
app/
├─ main.py         point d'entrée (create_app)
├─ core/           configuration (.env) et connexion à la base
├─ models/         M : modèles SQLAlchemy (une table = une classe)
├─ views/          V : schémas Pydantic (JSON reçu et renvoyé)
├─ controllers/    C : routes FastAPI
└─ seeders/        données de départ (python -m app.seeders)
migrations/        migrations Alembic
docs/              architecture-bdd.md (schéma), contrat-api.md (contrat avec le frontend)
```

## Installation

```bash
python -m venv .venv
.venv\Scripts\activate          # Windows
pip install -r requirements.txt
cp .env.example .env            # puis adapter DATABASE_URL
```

## Base de données

Créer le rôle et la base (une fois, avec un compte administrateur PostgreSQL) :

```sql
CREATE ROLE nexus LOGIN PASSWORD 'nexus';
CREATE DATABASE nexus OWNER nexus;
```

La migration initiale active l'extension `citext` ; il faut donc que le rôle puisse créer des extensions dans la base (c'est le cas du propriétaire, `citext` étant une extension « trusted » depuis PostgreSQL 13).

## Migrations (Alembic)

L'URL de la base est lue dans `DATABASE_URL` (`.env`) par `migrations/env.py` ; `alembic.ini` n'en contient pas.

| Commande | Rôle |
| --- | --- |
| `alembic upgrade head` | applique toutes les migrations |
| `alembic downgrade -1` | annule la dernière migration |
| `alembic current` | migration appliquée sur la base |
| `alembic history` | liste des migrations |
| `alembic revision --autogenerate -m "message"` | crée une migration d'après les changements des modèles (à relire avant de l'appliquer) |
| `alembic check` | vérifie que les modèles et la base sont alignés |
| `alembic upgrade head --sql` | affiche le SQL sans toucher à la base |

Après une modification des modèles : importer tout nouveau modèle dans `app/models/__init__.py`, générer la migration, la relire, puis l'appliquer.

## Seeders (données de départ)

```bash
alembic upgrade head
python -m app.seeders
```

Relançable sans risque : chaque ligne est retrouvée par sa clé (e-mail, sigle, nom du mandat, nom de la commission) puis mise à jour ; un mot de passe existant n'est jamais écrasé. Refusé si `APP_ENV=production`.

Contenu :

| Donnée | Valeur |
| --- | --- |
| Super Admin | `nora@nexus.test` |
| Organisation | **JCI Cotonou Etoile**, sigle `JCICE`, devise XOF, onboarding terminé |
| Mandats | `2026` (actif), `2025` |
| Commissions du mandat 2026 | les 9 du frontend (Affaires et Entrepreneuriat … Secrétariat) |
| SG | `camille@jci-cotonou-etoile.test` (aussi Directrice de projet) |
| Officier | `yanis@…` : Communication et Marketing, Relations Extérieures |
| Directrice de projet | `lina@…` |
| Membre | `maya@…` |
| Invitée (pas encore activée) | `louise@…` |
| Compte désactivé | `hugo@…` |
| Types de réunion | Assemblée des membres, Conseil de coordination |

Mot de passe des comptes actifs : `SEED_PASSWORD` (`.env`), sinon `Nexus2026!`.
Les modèles Word ne sont pas créés par les seeders : ils demandent un fichier sur Cloudinary.

## Lancer l'API

```bash
uvicorn app.main:app --reload --port 8000
```

`GET /api/health` indique l'état de l'API et de la connexion à la base. Le frontend (`npm run dev`) redirige `/api` vers ce port.
