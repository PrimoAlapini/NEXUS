# Lot 3 : onboarding et configuration

Date : 26 décembre 2026. Branche : `feature/rezah`, non commitée.

## Résultat

Un SG qui vient d'activer son compte est guidé en cinq étapes : identité et logo, premier mandat et types de réunion, commissions, modèles Word, invitations. Il retrouve ensuite tout dans **Configuration** après déconnexion. Les données de démo de la configuration (`demo.ts`) sont supprimées : toutes les pages lisent l'API.

## Backend

### Nouveaux fichiers

| Fichier | Rôle |
| --- | --- |
| `app/core/storage.py` | Dépôt des fichiers : Cloudinary (API REST signée, sans dépendance ajoutée) ou dossier local `STORAGE_DIR` hors production |
| `app/core/uploads.py` | Lecture du fichier envoyé comme corps brut : taille contrôlée pendant la lecture, nom tiré de `X-File-Name` et nettoyé |
| `app/models/configuration.py` | Règles des mandats, commissions, types de réunion et de l'onboarding |
| `app/models/templates.py` | Vérification du Word (`{{corps}}`), questions par défaut (D5), versions des modèles |
| `app/models/members.py` | Invitations de membres, tout ou rien |
| `app/views/configuration.py` | Formats d'entrée et de sortie |
| `app/controllers/organisation_controller.py` | Organisation, logo, types de réunion, onboarding, invitations |
| `app/controllers/mandate_controller.py` | Mandats et commissions |
| `app/controllers/template_controller.py` | Modèles Word |
| `tests/test_configuration.py` | 26 tests |

### Fichiers modifiés

- `app/core/errors.py` : `RuleError` (règle métier). Avec un champ, elle donne un 422 sur ce champ, indices de liste compris (`commissions.2.name`) ; sans champ, un 409 `{ detail, code }`. Messages français ajoutés pour les longueurs, dates, nombres, choix et formats.
- `app/core/config.py` : clés Cloudinary et `STORAGE_DIR`.
- `.env.example`, `.env` : `STORAGE_DIR`.
- `tests/conftest.py` : dossier de stockage temporaire, clés Cloudinary vidées pendant les tests.

### Règles appliquées

- **Mandats** :
  - fin après le début ;
  - deux noms ne peuvent pas donner le même code de référence (« 2026-2027 » et « 2026 2027 ») ;
  - le code ne peut plus changer une fois des documents signés ;
  - un nouveau mandat n'est actif que s'il n'y en avait aucun ; activer en désactive les autres.
- **Commissions** :
  - la liste envoyée remplace celle du mandat ;
  - doublons refusés sans tenir compte des majuscules ;
  - deux commissions peuvent échanger leurs noms ;
  - suppression refusée si un document l'utilise (D4, 409 `commission_in_use`).
- **Modèles Word** :
  - le fichier doit être un .docx contenant `{{corps}}`, même découpé en plusieurs morceaux par Word ;
  - lecture limitée à 30 Mo décompressés, contre les fichiers piégés ;
  - chaque envoi crée une version numérotée et active ;
  - sans nouveau fichier, celui de la version active est repris ; sans questions, celles de la version active ou celles par défaut ;
  - la procuration n'a pas de questions.
- **Logo** : 512 Ko au plus ; PNG, JPEG ou WebP, contrôlé sur le contenu réel. L'URL change à chaque logo, ce qui évite le cache du navigateur.
- **Organisation** : le sigle reste fixé par le Super Admin, car il entre dans les références des documents.
- **Onboarding** : terminer exige un mandat actif et au moins une commission (409 `onboarding_incomplete`). Les modèles et les membres peuvent attendre.
- **Invitations** : avancées depuis le lot 4 pour l'étape 5. Une adresse en double ou déjà connue bloque tout l'envoi, avec l'erreur sous l'adresse concernée.
- **Droits** :
  - lecture pour tout membre, écriture pour le SG seulement ;
  - données d'une autre organisation : 404 ;
  - chaque modification est inscrite dans `audit_logs`.

## Frontend

- `features/configuration/api.ts` : requêtes et mutations TanStack Query. Le fichier est envoyé brut, avec son nom dans `X-File-Name`. Après chaque modification, la session et l'état d'onboarding sont rafraîchis.
- Onglets réécrits : Identité (avec logo), Mandats et réunions (mandat actif, ajout, types de réunion), Commissions (choix du mandat, recopie du mandat précédent), Modèles Word (versions et éditeur de questions).
- `/app/demarrage` : reprend à l'étape renvoyée par l'API. L'étape 4 importe chaque Word dès qu'il est choisi. L'étape 5 affiche l'erreur sous l'adresse concernée, et l'écran final résume ce qui a été fait.
- `OnboardingGate` : tant que l'onboarding n'est pas terminé, les pages de création de document affichent un message et un lien pour reprendre la configuration.
- Correction : sur téléphone, le badge « Aucun modèle : … » de l'onglet Modèles débordait de l'écran ; il passe maintenant à la ligne.

## Vérifications

| Vérification | Résultat |
| --- | --- |
| `pytest` (base `nexus_test`) | **104 réussis** (78 avant ce lot) |
| `tsc -b`, `eslint .`, `prettier --check`, `npm run build` | OK |
| Parcours navigateur (Edge, Playwright) : création de l'organisation par le Super Admin, activation du SG, onboarding complet, reconnexion, nouveau mandat, recopie des commissions, activation, version 2 d'un modèle, procuration, refus pour un membre, isolation entre organisations | 47/48 ; le seul échec (débordement sur téléphone) est corrigé et revérifié |
| Largeur téléphone (375 px) : étapes de l'onboarding et onglets de configuration | aucun débordement |
| Cloudinary avec les vraies clés : logo public, Word protégé, puis suppression des fichiers de test | logo 200 ; Word **401 sans signature** ; suppression confirmée |

## Ce qui n'a pas été vérifié ou reste à faire

- Le parcours navigateur a utilisé le stockage local. Cloudinary a été testé directement sur le module de stockage, pas à travers l'écran, et la redirection 302 du logo vers Cloudinary n'a pas été vue dans un navigateur.
- L'envoi réel des e-mails d'invitation (SMTP) n'est pas testé : les liens ont été lus dans la console de l'API.
- L'API ne bloque pas encore la création de documents avant la fin de l'onboarding : la route `POST /documents` arrive au lot 5, qui fera ce contrôle.
- Les modèles Word importés ne servent pas encore : la génération du document arrive au lot 6. Le téléchargement des Word protégés demandera alors des URL signées à durée limitée.
- La tuile « 4 modèles configurés » de l'accueil reste une donnée de démo (lot 5).
- Supprimer un logo ou remplacer un modèle ne supprime pas l'ancien fichier sur Cloudinary : les versions passées restent consultables, ce qui est voulu pour les modèles.
