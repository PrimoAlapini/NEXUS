# NEXUS : contrat entre l'API FastAPI et le frontend

Ce que le client Axios du frontend (`nexus_frontend/src/shared/api`) attend de l'API.

## Préfixe

Toutes les routes sont sous `/api`. En local, Vite redirige `/api` vers `http://localhost:8000`.

## Session

- Après connexion, l'API pose un cookie de session **HttpOnly**, `Secure` en production, `SameSite=Lax`.
- Le frontend envoie les cookies à chaque requête (`withCredentials`).
- Session absente ou expirée → **401**. Le frontend appelle alors son handler de déconnexion.

## CSRF (« double cookie »)

| Élément | Valeur |
| --- | --- |
| Route qui pose le jeton | `GET /api/auth/csrf` → **204**, pose le cookie `nexus_csrf` |
| Cookie | `nexus_csrf`, **lisible par JavaScript** (pas HttpOnly), `SameSite=Lax`, `Path=/` |
| En-tête renvoyé par le frontend | `X-CSRF-Token: <valeur du cookie>` |
| Méthodes contrôlées | `POST`, `PUT`, `PATCH`, `DELETE` |
| Jeton absent ou différent du cookie | **403** `{ "detail": "...", "code": "csrf_invalid" }` |

Sur ce 403 précis, le frontend redemande `GET /api/auth/csrf` puis rejoue la requête une seule fois.

## Erreurs

Erreur métier (`HTTPException`) :

```json
{ "detail": "Ce compte est désactivé.", "code": "account_disabled" }
```

`code` est facultatif. Il permet au frontend de choisir un message sans dépendre du texte.

Erreur de validation (**422**, format natif FastAPI, inchangé) :

```json
{ "detail": [{ "loc": ["body", "email"], "msg": "Field required", "type": "missing" }] }
```

Le frontend en tire `fieldErrors = { "email": ["Field required"] }` : le premier élément de `loc` (`body`, `query`, `path`…) est retiré, et le reste est joint par des points. Les messages s'affichent tels quels sous les champs : il faudra les traduire en français côté API.

| Code HTTP | `ApiError.kind` côté frontend |
| --- | --- |
| 401 | `unauthenticated` |
| 403 | `forbidden` |
| 404 | `notFound` |
| 422 | `validation` |
| 5xx | `server` |
| pas de réponse | `network` |

## Reste à faire côté API

- la route `GET /api/auth/csrf` et le contrôle CSRF (middleware) ;
- une exception métier qui produit `{ detail, code }` ;
- la traduction en français des messages de validation Pydantic.
