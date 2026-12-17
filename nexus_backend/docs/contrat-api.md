# NEXUS : contrat entre l'API FastAPI et le frontend

Ce que l'API garantit et ce que le client Axios du frontend (`nexus_frontend/src/shared/api`) en attend.

> À jour au 17 décembre 2026 : socle, **authentification (lot 1)** et **Super Admin (lot 2)**. Chaque lot ajoute ses routes ici.
> Version interactive, générée depuis le code : `http://localhost:8000/api/docs` (désactivée en production).

## 1. Règles communes

- Toutes les routes sont sous `/api`. En local, Vite redirige `/api` vers `http://localhost:8000`.
- JSON en **camelCase** dans les deux sens (`firstName`, `currentPassword`).
- Un **204** n'a pas de corps.

### Session

- Après connexion ou activation, l'API pose le cookie `nexus_session` : **HttpOnly**, `SameSite=Lax`, `Secure` en production.
- Durée : 7 jours (`SESSION_DAYS`), prolongée à l'usage.
- Le frontend envoie les cookies à chaque requête (`withCredentials`).
- Session absente, expirée, ou compte désactivé entre-temps → **401** `unauthenticated`. Le frontend revient à la connexion.

### CSRF (« double cookie »)

| Élément | Valeur |
| --- | --- |
| Route qui pose le jeton | `GET /api/auth/csrf` → **204**, pose le cookie `nexus_csrf` |
| Cookie | `nexus_csrf`, **lisible par JavaScript** (pas HttpOnly), `SameSite=Lax`, `Path=/` |
| En-tête renvoyé par le frontend | `X-CSRF-Token: <valeur du cookie>` |
| Méthodes contrôlées | `POST`, `PUT`, `PATCH`, `DELETE`, y compris la connexion |
| Jeton absent ou différent du cookie | **403** `csrf_invalid` |

Le jeton est lié à la session : il change à la connexion, et les routes protégées refusent celui d'une autre session. Sur un 403 `csrf_invalid`, le frontend redemande `GET /api/auth/csrf` puis rejoue la requête une seule fois.

### Erreurs

Erreur métier. `code` est facultatif ; il permet de réagir sans dépendre du texte :

```json
{ "detail": "Ce compte est désactivé. Contactez le Secrétaire Général de votre organisation.", "code": "account_disabled" }
```

Erreur sur un champ (**422**), qu'elle vienne du format ou d'une règle métier :

```json
{ "detail": [{ "loc": ["body", "email"], "msg": "Ce champ est obligatoire.", "type": "missing" }] }
```

Le frontend en tire `fieldErrors = { "email": ["Ce champ est obligatoire."] }` : le premier élément de `loc` est retiré, le reste est joint par des points. Les messages sont en français et s'affichent tels quels sous les champs. La valeur saisie n'est jamais renvoyée.

| Code HTTP | `ApiError.kind` côté frontend |
| --- | --- |
| 401 | `unauthenticated` |
| 403 | `forbidden` |
| 404 | `notFound` |
| 422 | `validation` |
| 5xx | `server` |
| pas de réponse | `network` |

| `code` | HTTP | Sens |
| --- | --- | --- |
| `unauthenticated` | 401 | Pas de session valable |
| `invalid_credentials` | 401 | E-mail ou mot de passe incorrect (même réponse si le compte n'existe pas) |
| `account_disabled` | 403 | Compte désactivé (dit seulement si le mot de passe est bon) |
| `organisation_disabled` | 403 | Organisation désactivée |
| `forbidden` | 403 | Rôle insuffisant |
| `csrf_invalid` | 403 | Jeton CSRF absent ou périmé |
| `organisation_not_found` | 404 | Organisation inconnue ou supprimée |
| `organisation_disabled` | 409 | Invitation renvoyée alors que l'organisation est désactivée |
| `already_activated` | 409 | Invitation renvoyée alors que le SG a déjà activé son compte |
| `link_expired` | 410 | Lien inconnu, expiré, remplacé ou déjà utilisé |
| `too_many_attempts` | 429 | Limite atteinte ; en-tête `Retry-After` en secondes |

## 2. Routes

### État

| Route | Réponse |
| --- | --- |
| `GET /health` | `{ status, app, environment, database }` |

### Authentification

« Session » : la route exige d'être connecté.

| Route | Session | Corps envoyé | Succès | Erreurs propres à la route |
| --- | --- | --- | --- | --- |
| `GET /auth/csrf` | non | | 204 + cookie | |
| `POST /auth/login` | non | `{ email, password }` | 200 `Account` + cookies | 401 `invalid_credentials`, 403 `account_disabled`, 403 `organisation_disabled`, 429 |
| `POST /auth/logout` | non | | 204, cookies effacés (même si la session avait expiré) | |
| `GET /auth/me` | oui | | 200 `Account` | |
| `POST /auth/invitation` | non | `{ token }` | 200 `{ email, organisation }` (`organisation` peut être `null`) | 410 |
| `POST /auth/activation` | non | `{ token, firstName, lastName, password }` | 200 `Account` + cookies | 410, 422 |
| `POST /auth/password/forgot` | non | `{ email }` | 204, que le compte existe ou non | 429 |
| `POST /auth/password/check` | non | `{ token }` | 204 si le lien est valable | 410 |
| `POST /auth/password/reset` | non | `{ token, password }` | 204, toutes les sessions du compte sont fermées | 410, 422 |
| `PUT /auth/password` | oui | `{ currentPassword, newPassword }` | 204, les **autres** sessions sont fermées | 422 sur le champ concerné, 429 |

`Account` (type `User` du frontend, `src/shared/domain/models.ts`) :

```json
{
  "id": 3,
  "firstName": "Yanis",
  "lastName": "Martin",
  "email": "yanis@jci-cotonou-etoile.test",
  "status": "active",
  "roles": ["member", "unit_head"],
  "organisation": {
    "id": 1,
    "name": "JCI Cotonou Etoile",
    "code": "JCICE",
    "status": "active",
    "onboardingCompleted": true
  },
  "mandate": { "id": 1, "name": "2026" },
  "commissions": [{ "id": 4, "name": "Relations Extérieures" }]
}
```

- `roles` : `super_admin`, `member`, `org_admin` (SG), `unit_head` (officier), `project_lead`. Calculés à chaque requête pour le **mandat actif**.
- `organisation` et `mandate` valent `null` pour le Super Admin ; `mandate` vaut aussi `null` si aucun mandat n'est actif.

### Règles du mot de passe

De 10 à 128 caractères, avec des lettres et au moins un chiffre, sans la partie de l'e-mail située avant `@`. Elles existent des deux côtés et doivent rester identiques : `app/models/credentials.py` et `features/auth/schemas.ts`.

### Liens envoyés par e-mail

| Lien | Page du frontend | Durée |
| --- | --- | --- |
| Activation | `/activation?jeton=…` | 7 jours, une seule utilisation |
| Réinitialisation | `/reinitialisation?jeton=…` | 60 minutes, une seule utilisation |

Un nouveau lien annule le précédent du même type. Le jeton est envoyé à l'API dans le corps, jamais dans l'URL, pour ne pas apparaître dans ses journaux.

### Limites

| Action | Limite |
| --- | --- |
| Mot de passe faux, même adresse IP et même e-mail | 5 par 15 minutes (connexion et changement depuis le profil confondus) |
| Connexions ratées, même adresse IP | 30 par 15 minutes |
| Réinitialisation, même adresse IP et même e-mail | 3 e-mails par heure ; au-delà, 204 sans envoi |
| Réinitialisation, même adresse IP | 20 demandes par heure |

### Super Admin : organisations

Toutes ces routes exigent le rôle `super_admin` : 401 sans session, 403 `forbidden` pour tout autre compte, SG compris. Avec un identifiant inconnu : 404 `organisation_not_found`.

| Route | Corps envoyé | Succès | Erreurs propres à la route |
| --- | --- | --- | --- |
| `GET /admin/organisations` | | 200 `PlatformOrganisation[]`, par nom | |
| `POST /admin/organisations` | `{ name, code, sgEmail }` | 201 `PlatformOrganisation`, lien d'activation envoyé au SG | 422 sur `name`, `code`, `sgEmail` |
| `GET /admin/organisations/{id}` | | 200 `PlatformOrganisation` | |
| `POST /admin/organisations/{id}/invitation` | | 200 `PlatformOrganisation`, nouveau lien envoyé ; le précédent est annulé | 409 `already_activated`, 409 `organisation_disabled` |
| `POST /admin/organisations/{id}/disable` | | 200 `PlatformOrganisation`, membres déconnectés | |
| `POST /admin/organisations/{id}/enable` | | 200 `PlatformOrganisation` | |
| `DELETE /admin/organisations/{id}` | | 204, suppression logique | |

Désactiver une organisation déjà désactivée (ou réactiver une organisation active) répond 200 sans rien changer.

`PlatformOrganisation` (`src/features/platform/types.ts`) :

```json
{
  "id": 2,
  "name": "Maison des Associations",
  "code": "MDA",
  "status": "pending",
  "onboardingCompleted": false,
  "sg": {
    "name": null,
    "email": "secretariat@mda.test",
    "status": "invited",
    "invitedAt": "2026-12-17T10:00:00Z",
    "invitationExpiresAt": "2026-12-24T10:00:00Z"
  },
  "members": 0,
  "signedDocuments": 0,
  "createdAt": "2026-12-17T10:00:00Z"
}
```

- `status` : `disabled` si l'organisation est désactivée, sinon `pending` tant qu'aucun SG n'a activé son compte, sinon `active`.
- `sg` : s'il y a plusieurs SG, le premier dont le compte est actif. `null` s'il n'y en a aucun. `name` est `null` avant l'activation ; les dates d'invitation sont `null` si aucun lien n'a été envoyé.
- `members` : comptes **actifs** (SG compris, ni invités ni désactivés). `signedDocuments` : documents signés au moins une fois.
- `code` : de 3 à 12 lettres sans accent ou chiffres, mis en majuscules par l'API, unique parmi les organisations non supprimées.
- `sgEmail` : ne doit appartenir à aucun compte NEXUS existant.
- Suppression : l'espace et ses comptes disparaissent, les données restent en base. Le code et les adresses e-mail redeviennent disponibles. Aucune route ne permet de revenir en arrière.

## 3. Protéger une nouvelle route

```python
from app.core.auth import CurrentAccount, DbSession, require_roles

Secretariat = Annotated[CurrentAccount, Depends(require_roles(Role.ORG_ADMIN))]

@router.get("/members")
def members(current: Secretariat, db: DbSession): ...
```

Toute lecture ou écriture de données d'une organisation est filtrée par `current.organisation_id`, jamais par un identifiant reçu du navigateur.
