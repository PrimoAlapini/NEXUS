# NEXUS : architecture de la base de données (proposition)

> Statut : **proposition à valider**. Rien n'est encore créé en base (ni modèles SQLAlchemy, ni migrations Alembic).
> Déduite du frontend (`nexus_frontend/src`), en particulier `shared/domain`, `features/*/demo.ts` et `locales/fr.json`.

SGBD : **PostgreSQL** (psycopg 3 est déjà installé). Clés primaires `BIGINT` auto-incrémentées (le frontend manipule des `id: number`). Toutes les tables ont `created_at` / `updated_at` (`timestamptz`), non répétés ci-dessous.

---

## 1. Vue d'ensemble

```mermaid
erDiagram
    organisations ||--o{ users : "membres"
    organisations ||--o{ mandates : ""
    organisations ||--o{ meeting_types : ""
    organisations ||--o{ document_templates : ""
    document_templates ||--o{ template_questions : ""
    mandates ||--o{ commission_assignments : ""
    mandates ||--o{ project_lead_assignments : ""
    commissions ||--o{ commission_assignments : ""
    users ||--o{ commission_assignments : "officier"
    users ||--o{ project_lead_assignments : "DP"
    users ||--o{ user_tokens : ""
    users ||--o{ sessions : ""
    organisations ||--o{ documents : ""
    mandates ||--o{ documents : ""
    users ||--o{ documents : "auteur"
    documents ||--o{ document_versions : ""
    document_templates ||--o{ document_versions : "modèle figé"
    document_versions ||--o{ document_answers : ""
    document_versions ||--o{ document_sections : ""
    document_versions ||--o| signatures : ""
    document_versions ||--o| reviews : ""
```

Quatre blocs :

| Bloc | Tables |
| --- | --- |
| Comptes et accès | `organisations`, `users`, `user_tokens`, `sessions` |
| Configuration d'une organisation | `mandates`, `meeting_types`, `commissions`, `commission_assignments`, `project_lead_assignments`, `document_templates`, `template_questions` |
| Documents | `documents`, `document_versions`, `document_answers`, `document_sections`, `signatures`, `reviews`, `reference_counters` |
| Traçabilité | `audit_logs` |

---

## 2. Choix structurants

1. **Les rôles ne sont pas stockés dans une table de rôles.** Ils sont calculés :
   - `super_admin` → `users.is_super_admin` ;
   - `org_admin` (SG) → `users.is_org_admin` ;
   - `member` → tout compte rattaché à une organisation ;
   - `unit_head` (Officier) → existe une ligne `commission_assignments` pour ce compte **dans le mandat actif** ;
   - `project_lead` (DP) → existe une ligne `project_lead_assignments` **dans le mandat actif**.

   Ainsi, au changement de mandat, Officiers et DP perdent automatiquement leur rôle, comme le dit l'écran Affectations (« les affectations ne concernent que cette organisation et ce mandat »).
2. **Un document a plusieurs versions.** Le document porte l'identité (type, titre, contexte, référence) ; chaque version porte le contenu, la signature et la décision du SG. Une correction demandée ⇒ nouvelle version.
3. **Une version signée est figée** : texte, modèle utilisé, fonction du signataire, empreinte SHA-256 et code de vérification sont copiés au moment de la signature, jamais recalculés.
4. **La procuration (PRO) n'est pas enregistrée** (« Aucun document n'est enregistré dans NEXUS »). Seule une ligne `audit_logs` trace sa génération (optionnel).
5. **Les 9 commissions sont un catalogue global fixe** (table remplie par migration). Chaque organisation ne change que le *vocabulaire* (« Commission », « Responsable »), stocké sur `organisations`.
6. **Statut « pending » d'une organisation non stocké** : il se déduit (SG encore `invited`). On ne stocke que `active` / `disabled`.
7. **Fichiers** (logo, modèles Word, Word signés, tracés de signature) : stockés hors base (disque ou stockage objet), la base garde chemin + taille + SHA-256.

---

## 3. Tables

### 3.1 Comptes et accès

**`organisations`**

| Colonne | Type | Contraintes / remarques |
| --- | --- | --- |
| id | bigint | PK |
| name | varchar(150) | not null |
| code | varchar(20) | not null, **unique**, majuscules (« SILLAGE ») ; repris dans les références et noms de fichiers |
| status | enum `organisation_status` (`active`, `disabled`) | défaut `active` |
| currency | char(3) | défaut `EUR` |
| commission_label | varchar(60) | défaut « Commission » |
| commission_head_label | varchar(60) | défaut « Responsable » |
| validator_label | varchar(60) | défaut « Secrétariat général » |
| logo_path | varchar(255) | null ; PNG/JPG/WebP ≤ 512 Ko (contrôle applicatif) |
| created_by_id | bigint | FK `users` (le Super Admin) |

**`users`**

| Colonne | Type | Contraintes / remarques |
| --- | --- | --- |
| id | bigint | PK |
| organisation_id | bigint | FK `organisations`, **null pour le Super Admin** |
| email | citext | not null, **unique** (voir question Q1) |
| first_name, last_name | varchar(100) | **null tant que le compte est `invited`** (saisis à l'activation) |
| password_hash | varchar(255) | null tant que `invited` (argon2/bcrypt) |
| status | enum `account_status` (`invited`, `active`, `disabled`) | défaut `invited` |
| is_super_admin | boolean | défaut false |
| is_org_admin | boolean | défaut false |
| invited_by_id | bigint | FK `users`, null |
| activated_at, last_login_at | timestamptz | null |

Contraintes :
- `CHECK (is_super_admin = (organisation_id IS NULL))` : le Super Admin est hors organisation, tout autre compte en a une.
- `CHECK (status = 'invited' OR password_hash IS NOT NULL)`.

**`user_tokens`** (liens d'activation et de réinitialisation)

| Colonne | Type | Remarques |
| --- | --- | --- |
| id | bigint | PK |
| user_id | bigint | FK `users`, on delete cascade |
| purpose | enum (`activation`, `password_reset`) | |
| token_hash | char(64) | **unique** ; SHA-256 du jeton envoyé par e-mail (jamais le jeton en clair) |
| expires_at | timestamptz | activation : +7 jours |
| used_at | timestamptz | null tant que non utilisé |

« Renvoyer l'invitation » = nouveau jeton ; les anciens non utilisés sont invalidés.

**`sessions`** (sessions par cookie, comme l'attend le frontend)

| Colonne | Type | Remarques |
| --- | --- | --- |
| id | char(64) | PK, hash de l'identifiant de session du cookie |
| user_id | bigint | FK `users`, on delete cascade |
| csrf_token | char(64) | |
| ip_address | inet | null |
| user_agent | varchar(255) | null |
| expires_at | timestamptz | index |

> Alternative : session signée stateless (cookie JWT). La table permet de déconnecter un compte désactivé immédiatement ; c'est pourquoi je la propose.

### 3.2 Configuration de l'organisation

**`mandates`**

| Colonne | Type | Remarques |
| --- | --- | --- |
| id | bigint | PK |
| organisation_id | bigint | FK, not null |
| name | varchar(50) | « 2026 » ; unique `(organisation_id, name)` |
| start_date, end_date | date | `CHECK (end_date > start_date)` |
| is_active | boolean | **index unique partiel** `(organisation_id) WHERE is_active` : un seul mandat actif |

**`meeting_types`** (proposés dans les procurations)

| Colonne | Type | Remarques |
| --- | --- | --- |
| id | bigint | PK |
| organisation_id | bigint | FK |
| name | varchar(120) | unique `(organisation_id, name)` |
| position | smallint | ordre d'affichage |

**`commissions`** (catalogue global, 9 lignes insérées par migration, ids 1 à 9 comme dans `COMMISSIONS`)

| Colonne | Type |
| --- | --- |
| id | smallint PK |
| name | varchar(100) unique |
| position | smallint |

**`commission_assignments`** (Officiers du mandat)

| Colonne | Type | Remarques |
| --- | --- | --- |
| id | bigint | PK |
| mandate_id | bigint | FK `mandates`, cascade |
| commission_id | smallint | FK `commissions` |
| user_id | bigint | FK `users` |

- **unique `(mandate_id, commission_id)`** : une commission a au plus un officier par mandat ; un officier peut en tenir plusieurs.
- Contrôle applicatif : `user.organisation_id = mandate.organisation_id`.

**`project_lead_assignments`** (DP du mandat)

| Colonne | Type | Remarques |
| --- | --- | --- |
| id | bigint | PK |
| mandate_id | bigint | FK, cascade |
| user_id | bigint | FK |

Unique `(mandate_id, user_id)`.

**`document_templates`** (modèles Word versionnés, un actif par type)

| Colonne | Type | Remarques |
| --- | --- | --- |
| id | bigint | PK |
| organisation_id | bigint | FK |
| document_type | enum `document_type` (`DPJ`, `RMC`, `RPJ`, `PRO`) | |
| version | int | unique `(organisation_id, document_type, version)` |
| title | varchar(150) | |
| file_path | varchar(255) | |
| file_sha256 | char(64) | |
| is_active | boolean | index unique partiel `(organisation_id, document_type) WHERE is_active` |
| created_by_id | bigint | FK `users` |

Une nouvelle version de modèle ne modifie jamais l'ancienne : les documents déjà commencés gardent leur modèle.

**`template_questions`**

| Colonne | Type | Remarques |
| --- | --- | --- |
| id | bigint | PK |
| template_id | bigint | FK, cascade |
| position | smallint | unique `(template_id, position)` |
| section | varchar(120) | rubrique du texte alimentée (« Présentation ») |
| key | varchar(60) | unique `(template_id, key)` |
| label | varchar(255) | |
| answer_type | enum (`short`, `long`, `number`, `date`) | |
| required | boolean | |

### 3.3 Documents

**`documents`**

| Colonne | Type | Remarques |
| --- | --- | --- |
| id | bigint | PK |
| organisation_id | bigint | FK |
| mandate_id | bigint | FK : mandat dans lequel le document a été créé |
| author_id | bigint | FK `users` |
| document_type | enum `document_type` | `CHECK (document_type <> 'PRO')` |
| title | varchar(200) | |
| status | enum `document_status` (`draft`, `ready`, `submitted`, `to_correct`, `archived`) | **copie** du statut de la dernière version, pour les listes |
| current_version | int | numéro de la dernière version |
| reference | varchar(40) | **unique**, ex. `SILLAGE-DPJ-2026-015`, attribuée à la création |
| commission_id | smallint | FK, null : DPJ (facultatif), RMC (obligatoire) |
| project_id | bigint | FK `documents`, null : RPJ → le DPJ dont il fait le bilan |
| planned_date | date | null : DPJ |
| period_month | date | null : RMC, 1er jour du mois |
| period_label | varchar(100) | null : RPJ (« période ») |

Contraintes `CHECK` par type :
- RMC : `commission_id IS NOT NULL AND period_month IS NOT NULL` ;
- RPJ : `project_id IS NOT NULL`.

Index : `(organisation_id, status)`, `(author_id, updated_at DESC)`, `(mandate_id)`.

**`reference_counters`** (numérotation sans trou des références)

| Colonne | Type |
| --- | --- |
| organisation_id | bigint, PK composite |
| document_type | enum, PK composite |
| year | smallint, PK composite |
| last_number | int |

Incrément par `UPDATE … RETURNING` dans la transaction de création du document.

**`document_versions`**

| Colonne | Type | Remarques |
| --- | --- | --- |
| id | bigint | PK |
| document_id | bigint | FK, cascade |
| version | int | unique `(document_id, version)` |
| template_id | bigint | FK `document_templates` : modèle figé pour cette version |
| status | enum `document_status` | statut propre à la version (affiché dans l'historique) |
| draft_validated_at | timestamptz | null ; passage `draft` → `ready` |

Cycle : `draft` → `ready` (brouillon validé) → `submitted` (signé) → `archived` **ou** `to_correct` ; dans ce dernier cas, « Commencer la correction » crée la version n+1 en `draft` (copie des réponses et du texte).

**`document_answers`** (réponses au questionnaire)

| Colonne | Type | Remarques |
| --- | --- | --- |
| id | bigint | PK |
| version_id | bigint | FK, cascade |
| question_id | bigint | FK `template_questions` |
| value | text | null si non répondu |

Unique `(version_id, question_id)`.

**`document_sections`** (texte rédigé ; titres verrouillés, corps modifiable)

| Colonne | Type | Remarques |
| --- | --- | --- |
| id | bigint | PK |
| version_id | bigint | FK, cascade |
| position | smallint | unique `(version_id, position)` |
| title | varchar(150) | « I. Présentation » |
| body | text | les mentions `[à compléter : …]` restent dans le texte |

**`signatures`** (une par version signée, immuable)

| Colonne | Type | Remarques |
| --- | --- | --- |
| id | bigint | PK |
| version_id | bigint | FK, **unique** |
| signer_id | bigint | FK `users` |
| signer_name | varchar(200) | copie figée (« Lina Moreau ») |
| signer_role | varchar(150) | copie figée (« Directrice de projet », « Officier · Finances ») |
| signature_image_path | varchar(255) | tracé dessiné (non conservé dans le profil) |
| message | text | null ; « Message au secrétariat » |
| verification_code | char(9) | **unique**, format `XXXX-XXXX` |
| file_path | varchar(255) | Word généré |
| file_sha256 | char(64) | **index** : vérification par fichier |
| signed_at | timestamptz | |
| ip_address | inet | null, preuve |

La vérification publique lit `signatures` + `documents` + `organisations`, et signale « version remplacée » s'il existe une signature sur une version supérieure du même document.

**`reviews`** (décision du SG sur une version soumise)

| Colonne | Type | Remarques |
| --- | --- | --- |
| id | bigint | PK |
| version_id | bigint | FK, **unique** |
| reviewer_id | bigint | FK `users` |
| decision | enum (`archived`, `correction_requested`) | |
| reason | text | `CHECK (decision <> 'correction_requested' OR reason IS NOT NULL)` : motif obligatoire |
| decided_at | timestamptz | |

### 3.4 Traçabilité

**`audit_logs`**

| Colonne | Type | Remarques |
| --- | --- | --- |
| id | bigint | PK |
| organisation_id | bigint | FK, null (actions Super Admin) |
| actor_id | bigint | FK `users`, null (actions publiques) |
| action | varchar(60) | `user.invited`, `document.signed`, `proxy.generated`… |
| target_type, target_id | varchar(40), bigint | null |
| data | jsonb | détails |
| ip_address | inet | null |
| created_at | timestamptz | index |

---

## 4. Ce qui est calculé (pas stocké)

| Donnée de l'interface | Calcul |
| --- | --- |
| Rôles d'un compte | voir §2.1 |
| Statut `pending` d'une organisation | `status = 'active'` et son SG est `invited` |
| Nombre de membres / documents signés (Super Admin) | `COUNT` sur `users` / `signatures` |
| File « À valider » | versions `submitted` du mandat actif, triées par `signed_at` croissant |
| Archives | versions `archived` de l'organisation |
| « Version remplacée » (vérification) | signature plus récente sur le même document |

---

## 5. Questions à trancher

1. **E-mail unique globalement ?** Proposé : oui, une personne = une organisation (le `User` du frontend n'a qu'une `organisation`). Si une même personne doit pouvoir appartenir à plusieurs organisations, il faut une table `memberships` entre `users` et `organisations`.
2. **Mandat actif** : drapeau `is_active` choisi par le SG (proposé) ou calculé d'après les dates ?
3. **Référence** : numérotée par année civile (proposé, `-2026-015`) ou par mandat ?
4. **Unicité RMC** : un seul rapport par commission et par mois ? Si oui, index unique partiel `(organisation_id, commission_id, period_month) WHERE document_type = 'RMC'`.
5. **Archives** : le frontend parle de « versions validées » ; faut-il lister toutes les versions archivées ou seulement la dernière de chaque document ?
6. **Suppression** : aucune suppression physique proposée (comptes et organisations désactivés). Faut-il pouvoir supprimer un brouillon ?
7. **Stockage des fichiers** : disque local du serveur ou stockage objet (S3, MinIO) ?

## 6. Point d'attention : authentification

Le client API du frontend est écrit pour **Laravel Sanctum** : appel à `/sanctum/csrf-cookie`, cookie `XSRF-TOKEN`, code **419** pour un CSRF expiré, erreurs de validation **422** au format Laravel (`{ message, errors: { champ: [..] } }`). FastAPI ne fait rien de cela par défaut. Deux options :
- reproduire ce contrat côté FastAPI (route `/sanctum/csrf-cookie`, middleware CSRF, format d'erreur 422) : le frontend ne bouge pas ;
- adapter `nexus_frontend/src/shared/api` à un contrat FastAPI.
