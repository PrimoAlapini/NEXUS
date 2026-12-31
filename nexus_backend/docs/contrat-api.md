# NEXUS : contrat entre l'API FastAPI et le frontend

Ce que l'API garantit et ce que le client Axios du frontend (`nexus_frontend/src/shared/api`) en attend.

> À jour au 28 décembre 2026 : lots 1 à 6 (authentification, Super Admin, configuration, membres, documents, **signature, validation et archives**). Chaque lot ajoute ses routes ici.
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

Le frontend en tire `fieldErrors = { "email": ["Ce champ est obligatoire."] }` : le premier élément de `loc` est retiré, le reste est joint par des points. Les messages sont en français et s'affichent tels quels sous les champs. La valeur saisie n'est jamais renvoyée. Dans une liste, l'indice fait partie du chemin : `["body", "commissions", 2, "name"]` donne `commissions.2.name`.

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
| `already_activated` | 409 | Invitation renvoyée à un compte déjà activé |
| `link_expired` | 410 | Lien inconnu, expiré, remplacé ou déjà utilisé |
| `too_many_attempts` | 429 | Limite atteinte ; en-tête `Retry-After` en secondes |
| `mandate_not_found`, `template_not_found`, `logo_not_found`, `member_not_found`, `commission_not_found`, `document_not_found`, `file_not_found`, `code_not_found` | 404 | Élément inconnu, d'une autre organisation, ou que ce compte n'a pas le droit de lire |
| `report_exists` | 409 | Rapport mensuel déjà créé pour cette commission et ce mois |
| `template_missing` | 409 | Aucun modèle actif pour ce type de document |
| `no_active_mandate` | 409 | Aucun mandat actif |
| `document_locked` | 409 | Texte validé (revenir au brouillon) ou version signée |
| `draft_missing` | 409 | Brouillon pas encore rédigé |
| `document_signed` | 409 | Suppression d'un document signé |
| `document_in_use` | 409 | Suppression d'un DPJ sur lequel porte un rapport de projet |
| `document_not_ready` | 409 | Signature d'un document dont le texte n'est pas validé |
| `document_submitted` | 409 | Version suivante demandée alors que la version attend la décision du SG (D7) |
| `document_not_signed` | 409 | Version suivante demandée sur une version jamais signée |
| `already_reviewed` | 409 | Décision sur une version déjà archivée ou renvoyée |
| `last_org_admin` | 409 | L'organisation garderait moins d'un SG actif (D3) |
| `self_action` | 409 | Un SG tente de se désactiver ou de se supprimer |
| `member_invited` | 409 | Désactivation d'un compte pas encore activé |
| `commission_in_use` | 409 | Commission utilisée par un document : suppression refusée |
| `onboarding_incomplete` | 409 | Il manque un mandat actif ou une commission |
| `template_conflict` | 409 | Deux versions du même modèle envoyées en même temps |
| `template_invalid` | 409 | À la signature : le modèle Word figé est illisible ou n'a plus `{{corps}}` |
| `rule_violation` | 409 | Autre règle métier non respectée |
| `file_too_large` | 413 | Fichier au-delà de la limite de la route |
| `file_empty`, `file_type`, `template_invalid` | 422 | Fichier vide, type refusé, Word invalide ou sans `{{corps}}` |
| `storage_failed` | 502 | Cloudinary a refusé le fichier ou n'a pas répondu |
| `storage_unavailable` | 503 | Production sans Cloudinary configuré |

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

### Super Admin : modèles généraux (lot 8)

Un **modèle** est un fichier YAML, commun à toutes les organisations, qui fixe pour un type de document le questionnaire, les rubriques et les consignes de rédaction. Il est publié par le Super Admin (**403** pour tout autre compte). Le **gabarit**, lui, est le Word de sortie propre à chaque organisation (voir lot 3).

| Route | Corps envoyé | Succès | Erreurs propres à la route |
| --- | --- | --- | --- |
| `GET /admin/models` | | 200 `GeneralModel[]` : toutes les versions, par type puis de la plus récente à la plus ancienne | |
| `POST /admin/models` | fichier YAML brut (`X-File-Name`, voir « Envoi de fichiers ») | 201 `GeneralModelDetail`, nouvelle version **active** de son type | 413 `file_too_large` (200 Ko), 422 `file_empty`, 422 `model_invalid` (YAML illisible, pas en UTF-8, ou contenu refusé ; le message dit où : « Rubrique « x » : … », « Question « DP-01 » : … », « ligne N ») ; 409 `model_conflict` (deux envois simultanés) |
| `GET /admin/models/{id}` | | 200 `GeneralModelDetail` | 404 `model_not_found` |
| `GET /admin/models/{id}/source` | | 200 `application/yaml`, le fichier tel qu'il a été déposé (`attachment`) | 404 |
| `POST /admin/models/{id}/activate` | | 200 `GeneralModelDetail` ; les autres versions du type deviennent inactives | 404 |
| `DELETE /admin/models/{id}` | | 204 ; si c'était la version active, la plus récente des autres reprend sa place | 404 ; 409 `model_in_use` (un document l'utilise) |

- Le type vient du fichier lui-même (`document_type` : `document_projet`, `rapport_commission`, `rapport_projet`, `procuration`), pas de la route. Modifier un modèle = télécharger son YAML, le corriger, le téléverser : c'est une nouvelle version.
- Les documents déjà créés gardent la version de modèle avec laquelle ils ont été créés.
- Au déploiement, `python -m app.seeders` publie les fichiers de `app/seeders/general_models/` pour chaque type qui n'a pas encore de modèle actif ; une version publiée depuis l'interface n'est jamais remplacée.
- Champs non pris en charge : `show_if` doit être `null` (refusé sinon) ; `evaluate` est gardé mais ignoré ; `word_template` est ignoré (le gabarit appartient à l'organisation).

`GeneralModel` : `{ id, documentType, version, title, fileName, modelVersion, isActive, inUse, sections, questions, createdAt }` (`sections` et `questions` sont des nombres ; pour la procuration, `questions` compte ses champs). `GeneralModelDetail` ajoute `source` (le YAML), `sectionList: [{ code, numbering, title, required }]`, `questionList: [{ code, text, answerType, required }]` et `fixedText` (procuration, sinon `null`).

Journal : `model.published`, `model.activated`, `model.deleted`.

### Configuration de l'organisation (lot 3)

Lecture : tout membre de l'organisation. Écriture : SG seulement (**403** sinon). Le Super Admin n'a pas d'organisation : **403** partout. Un identifiant appartenant à une autre organisation répond **404**, comme s'il n'existait pas.

| Route | Corps envoyé | Succès | Erreurs propres à la route |
| --- | --- | --- | --- |
| `GET /organisation` | | 200 `OrganisationSettings` | |
| `PUT /organisation` | `{ name, currency, commissionLabel, commissionHeadLabel, validatorLabel }` | 200 `OrganisationSettings` | 422 ; `currency` : 3 lettres, mises en majuscules |
| `PUT /organisation/logo` | fichier brut (voir « Envoi de fichiers ») | 200 `OrganisationSettings` | 413 `file_too_large` (512 Ko), 422 `file_type` (PNG, JPEG, WebP seulement, contenu vérifié), 422 `file_empty` |
| `DELETE /organisation/logo` | | 200 `OrganisationSettings` | |
| `GET /organisation/logo?v={fileId}` | | 200 image (stockage local) ou 302 vers Cloudinary | 404 `logo_not_found` |
| `GET /organisation/meeting-types` | | 200 `{ names: string[] }` | |
| `PUT /organisation/meeting-types` | `{ names: string[] }` (30 au plus) | 200 `{ names }`, vides et doublons (majuscules ignorées) retirés | 422 |
| `GET /mandates` | | 200 `Mandate[]`, le plus récent en premier | |
| `POST /mandates` | `{ name, startDate, endDate }` | 201 `Mandate` ; actif seulement s'il n'y en avait aucun | 422 sur `name` (même nom ou même code de référence qu'un autre mandat, nom sans chiffre ni lettre), `endDate` (pas après le début) |
| `PUT /mandates/{id}` | `{ name, startDate, endDate }` | 200 `Mandate` | idem ; 422 sur `name` si le code change alors que des documents sont signés |
| `POST /mandates/{id}/activate` | | 200 `Mandate`, les autres mandats deviennent inactifs | 404 `mandate_not_found` |
| `GET /mandates/{id}/commissions` | | 200 `{ id, name }[]`, dans l'ordre d'affichage | 404 `mandate_not_found` |
| `PUT /mandates/{id}/commissions` | `{ commissions: [{ id?, name }] }` (60 au plus) | 200 la liste enregistrée | 422 sur `commissions.{i}.name` (doublon, majuscules ignorées) ou `commissions.{i}.id` (inconnu) ; 409 `commission_in_use` |
| `GET /templates` | | 200 `TemplateSlot[]` : DPJ, RMC, RPJ, PRO, chacun avec son gabarit actif ou `null` | |
| `GET /templates/{id}` | | 200 `Template` (toute version, même inactive) | 404 `template_not_found` |
| `POST /templates/files` | fichier Word brut | 201 `{ fileId, fileName }` | 413 `file_too_large` (10 Mo), 422 `template_invalid` (pas un .docx, ou sans `{{corps}}`), 422 `file_empty` |
| `POST /templates` | `{ documentType, title, fileId? }` | 201 `Template`, nouvelle version active du gabarit | 422 sur `fileId` (inconnu, ou aucun fichier à reprendre) ; 409 `template_conflict` (deux envois simultanés) |
| `GET /onboarding` | | 200 `OnboardingState` | |
| `POST /onboarding/complete` | | 200 `OnboardingState` ; sans effet si déjà terminé | 409 `onboarding_incomplete` |

Enregistrer les commissions remplace toute la liste du mandat : une commission avec `id` est renommée, une sans `id` est créée, une absente est supprimée. L'ordre reçu devient l'ordre d'affichage. Supprimer une commission utilisée par un document est refusé (**409** `commission_in_use`, décision D4). Recopier les commissions d'un autre mandat se fait côté frontend : lire ses commissions, puis les envoyer sans `id`.

`OrganisationSettings` (`src/features/configuration/types.ts`) :

```json
{
  "id": 1, "name": "JCI Cotonou Etoile", "code": "JCICE", "currency": "XOF",
  "commissionLabel": "Commission", "commissionHeadLabel": "Officier", "validatorLabel": "Secrétaire Général",
  "logoUrl": "/api/organisation/logo?v=12", "onboardingCompleted": true
}
```

`code` est fixé par le Super Admin et non modifiable ici : il entre dans les références des documents. `logoUrl` est `null` sans logo ; sa valeur change à chaque nouveau logo, ce qui évite le cache du navigateur.

`Mandate` : `{ id, name, code, startDate, endDate, isActive, commissionCount }`. `code` est le code de référence calculé à partir du nom (« 2026-2027 » et « 2026 2027 » donnent le même code, d'où le refus).

`Template` (un gabarit) :

```json
{
  "id": 7, "documentType": "DPJ", "version": 2, "title": "Fiche projet",
  "fileName": "fiche-projet.docx", "createdAt": "2026-12-26T10:00:00Z"
}
```

- `fileId` absent : la nouvelle version garde le fichier de la version active.
- Depuis le lot 8, un gabarit n'a plus de questions : elles viennent du modèle général (D10).

`OnboardingState` : `{ completed, step, hasActiveMandate, commissions, templates, members }`. `step` vaut `identite` sans mandat actif, `commissions` sans commission dans le mandat actif, sinon `gabarits`. Terminer exige un mandat actif et au moins une commission ; gabarits et membres peuvent attendre. `members` compte les comptes non désactivés autres que les SG.

### Membres et affectations (lot 4)

Annuaire : tout membre ; les membres non SG ne voient que les comptes actifs. Tout le reste : SG seulement. Un compte d'une autre organisation, ou supprimé, répond **404** `member_not_found`.

| Route | Corps envoyé | Succès | Erreurs propres à la route |
| --- | --- | --- | --- |
| `GET /members?search=` | | 200 `Member[]`, par nom puis adresse ; `search` (100 caractères au plus) cherche chaque mot dans le prénom, le nom et l'adresse | |
| `POST /members/invitations` | `{ emails: string[], orgAdmin?: false }` (1 à 50 adresses) | 201 `{ invited: string[] }`, un lien d'activation par adresse ; `orgAdmin` : les comptes seront SG | 422 sur `emails.{i}` (doublon dans la liste, compte NEXUS existant) ; rien n'est créé si une adresse est refusée |
| `POST /members/{id}/invitation` | | 200 `Member`, nouveau lien envoyé ; le précédent ne fonctionne plus | 409 `already_activated` |
| `POST /members/{id}/disable` | | 200 `Member`, compte déconnecté partout ; sans effet s'il l'est déjà | 409 `self_action`, `member_invited`, `last_org_admin` |
| `POST /members/{id}/enable` | | 200 `Member` ; sans effet s'il est déjà actif | |
| `DELETE /members/{id}` | | 204 | 409 `self_action`, `last_org_admin` |
| `PUT /members/{id}/org-admin` | `{ orgAdmin }` | 200 `Member` | 409 `last_org_admin` |
| `GET /mandates/{id}/assignments` | | 200 `Assignments` | 404 `mandate_not_found` |
| `PUT /commissions/{id}/officer` | `{ userId: number \| null }` | 200 `Assignments` du mandat de la commission | 404 `commission_not_found` ; 422 sur `userId` (inconnu, ou compte non actif) |
| `POST /mandates/{id}/project-leads` | `{ userId }` | 200 `Assignments` ; sans effet s'il l'était déjà | 404 `mandate_not_found` ; 422 sur `userId` |
| `DELETE /mandates/{id}/project-leads/{userId}` | | 200 `Assignments` | 404 `mandate_not_found` |

`Member` (`src/features/members/types.ts`) :

```json
{
  "id": 6, "firstName": null, "lastName": null, "email": "louise@jci-cotonou-etoile.test",
  "status": "invited", "roles": ["member"],
  "invitedAt": "2026-12-26T10:00:00Z", "invitationExpiresAt": "2027-01-02T10:00:00Z"
}
```

- `firstName` et `lastName` sont `null` tant que le compte n'est pas activé.
- `roles` : rôles dans le **mandat actif**, calculés comme pour `GET /auth/me`.
- `invitedAt` et `invitationExpiresAt` concernent le dernier lien d'activation ; `null` pour un compte activé.

`Assignments` : `{ mandateId, mandateName, isActive, commissions: [{ id, name, officerId }], projectLeadIds, members: [{ id, firstName, lastName, email, status }] }`. `members` contient les comptes actifs, plus les comptes affectés qui ne le sont plus (désactivés), pour que l'écran puisse les afficher.

Règles :

- **Toujours au moins un SG actif** (décision D3). Désactiver, supprimer ou retirer le rôle au dernier SG actif est refusé (**409** `last_org_admin`). Un SG invité ou désactivé ne compte pas. Ce contrôle verrouille l'organisation : deux SG ne peuvent pas se retirer le rôle en même temps.
- Un SG ne peut ni se désactiver ni se supprimer (**409** `self_action`). Il peut se retirer le rôle de SG s'il en reste un autre.
- Un compte invité ne se désactive pas (**409** `member_invited`) : on supprime l'invitation.
- Supprimer un compte est logique : il perd ses sessions, ses liens en attente et ses affectations, et son adresse redevient libre. Ses documents restent.
- Désactiver un compte garde ses affectations : il les retrouve s'il est réactivé.
- Seul un compte actif peut être nommé officier ou Directeur de projet. Un officier peut tenir plusieurs commissions. Les rôles changent dès la requête suivante (`GET /auth/me`).
- Chaque changement est inscrit dans `audit_logs` : `member.invited`, `member.invitation_resent`, `member.disabled`, `member.enabled`, `member.deleted`, `member.org_admin_granted`, `member.org_admin_revoked`, `assignment.officer_set`, `assignment.project_lead_added`, `assignment.project_lead_removed`.

### Documents : du contexte au brouillon validé (lot 5)

Un compte ne voit et ne modifie que **ses** documents : celui d'un autre membre répond **404** `document_not_found`, même pour le SG, qui lit les versions signées par `/submissions` (lot 6). Le Super Admin : **403**.

| Route | Corps envoyé | Succès | Erreurs propres à la route |
| --- | --- | --- | --- |
| `GET /documents?type=&search=` | | 200 `DocumentSummary[]`, le plus récemment modifié en premier ; `search` cherche chaque mot dans le titre | |
| `GET /documents/projects` | | 200 `{ id, title }[]` : DPJ du compte, à choisir pour un RPJ | |
| `GET /documents/templates` | | 200 `{ documentType, version, title, modelVersion }[]` : gabarits actifs, tout membre ; `modelVersion` `null` si aucun modèle n'est publié pour ce type | |
| `POST /documents` | voir « Contexte » | 201 `DocumentDetail`, version 1 en `draft` | 403 `forbidden` (rôle) ; 409 `onboarding_incomplete`, `no_active_mandate`, `model_missing` (aucun modèle publié), `template_missing` (aucun gabarit), `report_exists` ; 422 sur le champ concerné |
| `GET /documents/{id}` | | 200 `DocumentDetail` | |
| `PUT /documents/{id}/answers` | `{ answers: [{ code, value }] }` | 200 `DocumentDetail` ; seules les réponses envoyées changent, une valeur vide ou `null` efface la réponse | 409 `document_locked` ; 422 sur `answers.{i}.code` ou `answers.{i}.value` (tableau : `answers.{i}.value.{ligne}.{colonne}`) |
| `POST /documents/{id}/draft` | | 200 `DocumentDetail` avec ses `sections`, rédigées par l'IA | 409 `document_locked` ; 422 sur `answers.{CODE}` (question obligatoire sans réponse, ou trop courte) ; 503 `ai_unavailable` |
| `PUT /documents/{id}/sections` | `{ sections: [{ position, body }] }` | 200 `DocumentDetail` | 409 `document_locked`, `draft_missing` ; 422 sur `sections.{i}.position` ou `.body` |
| `POST /documents/{id}/validate` | | 200 `DocumentDetail` en `ready` | 409 `document_locked`, `draft_missing` |
| `POST /documents/{id}/reopen` | | 200 `DocumentDetail` en `draft` ; sans effet s'il y est déjà | 409 `document_locked` (version signée) |
| `DELETE /documents/{id}` | | 204, suppression réelle (versions, réponses, texte) | 409 `document_signed`, `document_in_use` (un RPJ porte sur ce DPJ) |

**Contexte** (`POST /documents`) :

| Type | Rôle | Champs | Titre |
| --- | --- | --- | --- |
| `DPJ` | Directeur de projet | `title` (obligatoire, 200), `plannedDate` et `commissionId` (du mandat actif) facultatifs | `title` |
| `RMC` | Officier | `commissionId` (une de ses commissions), `periodMonth` « 2026-11 », pas un mois futur | « Commission · novembre 2026 » |
| `RPJ` | Directeur de projet | `projectId` (un de ses DPJ), `periodLabel` facultatif (100) | « Bilan · titre du DPJ » |

- `PRO` est refusé (422 sur `documentType`) : la procuration n'est jamais enregistrée.
- Un seul rapport mensuel par commission et par mois (**409** `report_exists`, avec le mois dans le message).
- Le document est rattaché au mandat actif, au **modèle général actif** et au **gabarit actif** du type, tous deux **figés** : une nouvelle version de l'un ou de l'autre ne change pas les documents existants.
- DPJ : le titre saisi devient la réponse de la question marquée `project_title` ; modifier cette réponse renomme le document (RPJ : « Bilan · réponse »).
- RPJ : les réponses des questions `prefill_from` sont recopiées depuis la version en cours du DPJ choisi (`prefilled: true`). Pour un tableau, seules les colonnes communes sont reprises.

**Réponses** : identifiées par le `code` de la question du modèle (ex. `DP-02`), contrôlées selon son `answerType`.

| `answerType` | Valeur | Règle |
| --- | --- | --- |
| `text_short` | texte | une ligne, 500 caractères au plus |
| `text_long` | texte | 10 000 caractères au plus |
| `number` | texte | nombre, espaces acceptés (« 150 000 »), virgule ou point décimal |
| `date` | texte | date ISO `AAAA-MM-JJ` |
| `time` | texte | `HH:MM` ; « 9h » devient « 09:00 » |
| `table` | `[{ colonne: valeur }]` | colonnes du modèle seulement, lignes vides retirées, 50 lignes au plus, 500 caractères par cellule, chaque cellule contrôlée selon le type de sa colonne |

Une question peut demander un minimum (`minChars`) : il n'est vérifié qu'au moment de la rédaction.

**Rédaction du brouillon par IA** (décision D9, remplace D6) :
- Refusée (**422**, une erreur par question sur `answers.{CODE}`) tant qu'une question obligatoire est sans réponse (« Cette question est obligatoire. ») ou trop courte (« N caractères au minimum. »).
- Une rubrique par `section` du modèle, titrée « I. Titre » (ou le titre seul sans numérotation). Une rubrique facultative sans aucune réponse est omise.
- Le texte est rédigé par Claude (`ANTHROPIC_MODEL`, `claude-sonnet-5-6` par défaut) en un seul appel, en sortie JSON structurée (une clé par code de rubrique), selon la consigne et le nombre de mots maximal de chaque rubrique. Les réponses sont des données : rien n'est inventé ; une information manquante devient « [à compléter : …] ».
- Les tableaux ne passent pas par l'IA : ils sont recopiés des réponses, sous le texte de la rubrique qu'ils alimentent (`max_words: 0` : rubrique faite seulement de tableaux).
- **503** `ai_unavailable` si la clé n'est pas configurée, si le service est indisponible ou s'il refuse la demande ; rien n'est modifié.

**Corrections de l'auteur** : les titres sont verrouillés (un `title` envoyé est ignoré), seul `body` change. Rédiger à nouveau après avoir changé des réponses réécrit seulement les rubriques que l'auteur n'a pas corrigées (l'IA n'est appelée que pour elles) : `edited: true` marque celles qui sont gardées. Une rubrique corrigée reste même si elle n'a plus de réponse.

**Statuts** : `draft` (questionnaire, puis texte rédigé) → `validate` → `ready` (texte figé : ni réponses, ni texte, ni rédaction, **409** `document_locked`) → `reopen` → `draft`. La suite (signature, décision, version suivante) est décrite au lot 6.

`DocumentSummary` : `{ id, type, title, version, status, reference, updatedAt }`. `status` vaut `draft`, `ready`, `submitted`, `to_correct` ou `archived` (le frontend écrit `toCorrect`).

`DocumentDetail` (`src/features/documents/types.ts`) :

```json
{
  "id": 1, "type": "DPJ", "title": "Jardins ouverts", "status": "draft", "version": 1, "reference": null,
  "createdAt": "2026-12-26T10:00:00Z", "updatedAt": "2026-12-26T10:05:00Z",
  "mandate": { "id": 2, "name": "2026" }, "commission": { "id": 5, "name": "Formation" }, "project": null,
  "plannedDate": "2027-03-01", "periodMonth": null, "periodLabel": null,
  "template": { "id": 3, "documentType": "DPJ", "version": 1, "title": "Fiche projet" },
  "model": { "id": 1, "documentType": "DPJ", "version": 1, "title": "Fiche de projet" },
  "questions": [
    { "code": "DP-02", "text": "Quelle est l'idée du projet ?", "help": "…", "section": "Résumé du projet", "answerType": "text_long", "required": true, "minChars": 80, "columns": [], "prefilled": false, "value": "Un jardin partagé…" },
    { "code": "DP-10", "text": "Budget", "help": "", "section": "Budget", "answerType": "table", "required": true, "minChars": null,
      "columns": [{ "code": "poste", "label": "Poste", "type": "text_short" }, { "code": "montant", "label": "Montant", "type": "number" }],
      "prefilled": false, "value": [{ "poste": "Bois", "montant": "150000" }] }
  ],
  "sections": [
    { "position": 0, "code": "resume", "title": "I. Résumé du projet", "body": "Texte rédigé…", "edited": false, "style": "normal", "tables": [] },
    { "position": 4, "code": "budget", "title": "V. Budget", "body": "", "edited": false, "style": "normal",
      "tables": [{ "question": "Budget", "columns": ["Poste", "Montant"], "numeric": [false, true], "rows": [["Bois", "150 000"]] }] }
  ],
  "draftValidatedAt": null,
  "versions": [{ "version": 1, "status": "draft", "templateVersion": 1, "modelVersion": 1, "createdAt": "2026-12-26T10:00:00Z", "draftValidatedAt": null }],
  "canDelete": true
}
```

`style` vaut `normal` ou `list` (un élément par ligne). La même forme `sections` est renvoyée par `/submissions` et `/archives`.

Journal : `document.created`, `document.draft_validated`, `document.reopened`, `document.deleted`.

### Signature, validation et archives (lot 6)

Cycle d'une version : `ready` → **signature** → `submitted` → décision du SG → `archived` **ou** `to_correct`. Depuis `to_correct` ou `archived` (jamais `submitted`, décision D7), l'auteur crée la version suivante.

#### Côté auteur

| Route | Corps envoyé | Succès | Erreurs propres à la route |
| --- | --- | --- | --- |
| `POST /documents/{id}/sign` | `{ image, consent, message? }` | 200 `DocumentDetail` en `submitted`, avec `signature` | 409 `document_not_ready`, `document_locked` (déjà signée), `template_invalid` ; 403 `forbidden` (rôle perdu) ; 422 sur `image` ou `consent` ; 502 `storage_failed` |
| `POST /documents/{id}/versions` | | 201 `DocumentDetail`, version n+1 en `draft` | 409 `document_submitted`, `document_not_signed` |
| `GET /documents/{id}/versions/{n}/file` | | 200 le Word signé (`attachment`, nom `RÉFÉRENCE-vN.docx`) | 404 |
| `GET /documents/{id}/versions/{n}/signature` | | 200 le tracé (PNG) | 404 |

- `image` : le tracé, en « data URL » PNG (`data:image/png;base64,…`), 300 Ko au plus, 4 000 px de côté au plus. Le contenu est vérifié, pas seulement le préfixe.
- `consent` : doit valoir `true` (422 « Cochez la case pour confirmer votre signature. »). `message` : 1 000 caractères au plus, « Message au secrétariat ».
- **Fonction du signataire**, vérifiée au moment de signer : « Directeur de projet » pour un DPJ ou un RPJ (rôle exigé), « {libellé de l'officier} · {commission} » pour un RMC (il faut être encore officier de cette commission). Sinon **403**.
- **Référence** : attribuée à la première signature (`ORG-TYPE-MANDAT-ANNÉE-NNN`), gardée par les versions suivantes. **Code de vérification** : `XXXX-XXXX` (lettres et chiffres sans 0, O, 1, I), nouveau à chaque version signée.
- **Tout ou rien** : référence, code, Word généré, dépôt du tracé et du Word (accès protégé), signature et statut sont faits dans une seule transaction. Si une étape échoue, rien n'est enregistré, le numéro de référence n'est pas consommé et les fichiers déjà déposés sont retirés.
- Deux signatures simultanées de la même version : le document est verrouillé, la seconde reçoit 409 `document_locked`.
- Un e-mail prévient chaque SG actif, sauf le signataire lui-même.
- **Version suivante** : elle garde le modèle figé, les réponses et le texte (corrections comprises) de la précédente, et la référence du document.

**Droits de lecture** d'une version (Word, tracé, examen, archives) :

| Compte | Versions lisibles |
| --- | --- |
| Auteur | toutes les siennes |
| SG | toutes les versions signées de l'organisation (`submitted`, `to_correct`, `archived`) |
| Tout membre | les versions `archived` |

Une version qu'un compte ne peut pas lire répond **404**, comme si elle n'existait pas. Le Word se télécharge par un simple lien (`<a href download>`) : le navigateur envoie le cookie de session, aucune URL Cloudinary n'est jamais donnée au navigateur.

`DocumentDetail` gagne :

```json
{
  "signature": {
    "signerName": "Lina Moreau", "signerRole": "Directeur de projet", "signedAt": "2026-12-28T10:00:00Z",
    "reference": "JCICE-DPJ-2026-2026-001", "verificationCode": "7MDE-NCN7",
    "sha256": "835ebf4a…", "message": "Budget complété."
  },
  "review": { "decision": "correction_requested", "reason": "Précisez le budget.", "decidedAt": "2026-12-28T11:00:00Z" },
  "canCreateVersion": true,
  "versions": [{ "version": 1, "status": "to_correct", "signedAt": "…", "verificationCode": "7MDE-NCN7", "review": { "…": "…" }, "…": "…" }]
}
```

`signature` et `review` concernent la version en cours (`null` si elle n'est pas signée, ou pas encore décidée). `decision` vaut `archived` ou `correction_requested`.

#### File « À valider » et décision (SG seulement)

| Route | Corps envoyé | Succès | Erreurs propres à la route |
| --- | --- | --- | --- |
| `GET /submissions` | | 200 `SignedSummary[]` : versions `submitted` du **mandat actif**, la plus ancienne signature en premier | |
| `GET /submissions/{id}` | | 200 `SignedDocument` de la version en cours, si elle est signée (à examiner ou déjà décidée) | 404 |
| `POST /submissions/{id}/archive` | | 200 `SignedDocument` en `archived` | 409 `already_reviewed` |
| `POST /submissions/{id}/correction` | `{ reason }` (1 à 2 000 caractères) | 200 `SignedDocument` en `to_correct` | 422 sur `reason` ; 409 `already_reviewed` |

- Le SG peut décider sur **son propre document** (décision D8) : le journal porte alors `"own_document": true`.
- Un e-mail prévient l'auteur de la décision (avec le motif pour une correction), sauf s'il est lui-même le SG qui décide.
- Deux décisions simultanées : le document est verrouillé, la seconde reçoit 409 `already_reviewed`.

#### Archives (tout membre)

| Route | Succès | Erreurs |
| --- | --- | --- |
| `GET /archives?type=&search=` | 200 `SignedSummary[]` : **toutes** les versions `archived` de l'organisation, la plus récemment archivée en premier ; `search` cherche chaque mot dans le titre | |
| `GET /archives/{id}?version=` | 200 `SignedDocument` ; sans `version`, la dernière version archivée du document | 404 si la version n'est pas archivée |

`SignedSummary` : `{ id, type, title, version, status, reference, author: { id, name }, signedAt, decidedAt, updatedAt, message }` (`updatedAt` : la décision, sinon la signature).

`SignedDocument` : `{ id, type, title, version, status, reference, author, mandate, commission, project, plannedDate, periodMonth, periodLabel, sections: [{ position, title, body }], signature, review, versions: [{ version, status, signedAt, verificationCode }] }`. `versions` ne contient que les versions signées que le compte peut lire : un simple membre n'y voit que les versions archivées.

#### Word généré

Le Word signé est construit à partir du **gabarit figé** de la version. Balises reconnues dans le corps du document, les en-têtes et les pieds de page (Word peut les découper en plusieurs morceaux, elles sont quand même reconnues) :

| Balise | Remplacée par |
| --- | --- |
| `{{corps}}` (obligatoire) | les rubriques du texte validé : titre en gras, puis un paragraphe par ligne (« • » pour une rubrique en liste), puis ses tableaux (bordures, ligne d'en-tête grise répétée, nombres alignés à droite), avec la mise en forme du paragraphe de la balise |
| `{{<word_block>}}` (facultatif) | la rubrique dont le `word_block` du modèle porte ce nom, placée là au lieu de `{{corps}}` (D12) |
| `{{titre}}`, `{{organisation}}`, `{{mandat}}`, `{{commission}}`, `{{version}}` | le contexte du document |
| `{{reference}}`, `{{code}}`, `{{date}}`, `{{signataire}}`, `{{fonction}}` | la signature (`{{date}}` en toutes lettres) |
| `{{signature}}` | le bloc de signature : « Signé par… », référence, code, lien de vérification et tracé (corps du document seulement) |

Sans `{{signature}}`, le bloc est ajouté juste après le texte. Une balise inconnue reste telle quelle. L'empreinte SHA-256 du fichier produit est enregistrée avec la signature (vérification par fichier au lot 7).

Journal : `document.signed` (avec la référence et le code), `document.version_created`, `document.archived`, `document.correction_requested`.

### Procuration et vérification publique (lot 7)

#### Procuration (membre connecté)

| Route | Corps envoyé | Succès | Erreurs propres à la route |
| --- | --- | --- | --- |
| `GET /proxies/model` | | 200 `{ version, fields: QuestionAnswer[], fixedText }` : les champs du modèle PRO actif | 409 `model_missing` |
| `POST /proxies` | `{ values: { code: valeur } }` | 200 le Word (`attachment`, nom `procuration-AAAA-MM-JJ.docx`, date du jour) | 409 `onboarding_incomplete`, `model_missing`, `template_missing` (aucun gabarit PRO), `template_invalid` ; 422 sur `values.<code>` |

- **Rien n'est enregistré** comme document : ni référence, ni code, ni signature. Le journal `proxy.generated` ne garde que la liste des codes remplis, aucune valeur personnelle. La procuration se signe à la main.
- Les champs viennent du modèle (`fields` du YAML, types `text_short`, `date`, `time`) : par exemple `beneficiaire_nom`, `beneficiaire_prenoms`, `beneficiaire_poste`, `evenement`, `date_evenement`, `heure_evenement`, `lieu_evenement`, `lieu_etablissement`. Un code inconnu est refusé (« Ce champ n'existe pas dans le modèle. »), un champ obligatoire vide aussi.
- Le Word est construit à partir du gabarit PRO actif. Chaque champ a sa balise (`{{beneficiaire_nom}}`, …, valeur mise en forme : date en toutes lettres, « 15 h 30 ») ; les balises système sont `{{organisation}}`, `{{mandant}}`, `{{mandant_nom}}`, `{{mandant_prenoms}}`, `{{fonction}}`, `{{date}}` ; `{{organisation_coordonnees}}` reste vide (aucun champ ne la renseigne encore). `{{corps}}` reçoit les champs sans balise dans le gabarit (« Libellé valeur »), puis le texte fixe du modèle, où `{meta.organisation}` est remplacé.
- En cas d'erreur, la réponse reste du JSON `{ detail, code }` : le frontend, qui attend un fichier (`responseType: "blob"`), la relit avant d'en tirer l'`ApiError`.

#### Vérification publique (sans connexion)

| Route | Succès | Erreurs |
| --- | --- | --- |
| `GET /verification/{code}` | 200 `VerificationView` | 404 `code_not_found` ; 429 `too_many_attempts` |

- Le code est accepté en minuscules, avec ou sans tiret, avec espaces (`abcd efgh` → `ABCD-EFGH`). Un code mal formé (pas 8 lettres ou chiffres) répond aussi 404 `code_not_found`, et compte dans la limite comme les autres.
- **Limite** : 30 vérifications par adresse IP sur 15 minutes, puis 429 avec `Retry-After: 900`. Chaque appel est journalisé (`verification.checked`, `{ code, found }`), ce qui sert au décompte.
- **Jamais le contenu** : ni titre, ni texte, ni auteur du document.

```json
{
  "code": "7MDE-NCN7", "organisation": "JCI Cotonou Etoile", "documentType": "DPJ",
  "reference": "JCICE-DPJ-2026-2026-001", "signerName": "Lina Moreau", "signerRole": "Directeur de projet",
  "signedAt": "2026-12-28T10:00:00Z", "version": 1, "sha256": "835ebf4a…",
  "replaced": true, "latestVersion": 2
}
```

- `replaced` : une version **signée** plus récente du même document existe ; `latestVersion` est alors son numéro (sinon celui de la version vérifiée).
- **Vérification par fichier** : le navigateur calcule l'empreinte SHA-256 du Word choisi par le visiteur (`crypto.subtle`) et la compare à `sha256`. Le fichier n'est jamais envoyé à l'API, donc jamais conservé.
- Le Word signé porte le lien `{FRONTEND_URL}/verification?code=XXXX-XXXX` : la page lance la vérification dès l'ouverture.

Journal : `proxy.generated`, `verification.checked`.

### Envoi de fichiers

Le fichier est envoyé **tel quel** comme corps de la requête, sans formulaire multipart :

| En-tête | Valeur |
| --- | --- |
| `Content-Type` | type du fichier (`image/png`, `application/vnd.openxmlformats-officedocument.wordprocessingml.document`…) |
| `X-File-Name` | nom d'origine, encodé avec `encodeURIComponent` ; facultatif |
| `X-CSRF-Token` | comme toute écriture |

La taille est contrôlée pendant la lecture (**413** `file_too_large` au-delà de la limite), puis le contenu réel est vérifié : l'extension et le `Content-Type` ne suffisent pas. Les fichiers vont sur Cloudinary si les trois clés `CLOUDINARY_*` sont remplies. Les logos sont publics, les gabarits Word en accès protégé. Les modèles YAML (Super Admin) ne vont pas dans le stockage : leur texte est enregistré en base. Sinon, hors production, ils vont dans le dossier `STORAGE_DIR`. En production sans Cloudinary : **503** `storage_unavailable`. Si Cloudinary refuse ou ne répond pas : **502** `storage_failed`.

## 3. Protéger une nouvelle route

```python
from app.core.auth import CurrentAccount, DbSession, require_roles

Secretariat = Annotated[CurrentAccount, Depends(require_roles(Role.ORG_ADMIN))]

@router.get("/members")
def members(current: Secretariat, db: DbSession): ...
```

Toute lecture ou écriture de données d'une organisation est filtrée par `current.organisation_id`, jamais par un identifiant reçu du navigateur.
