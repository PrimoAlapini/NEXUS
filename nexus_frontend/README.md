# NEXUS : frontend

Application React (single page app) qui parle à une API séparée. Interface en français.

Pour démarrer : voir [COMMANDES.md](./COMMANDES.md).

## Stack

React + TypeScript strict + Vite · Tailwind · React Router · TanStack Query · Axios (API FastAPI) · Zod · ESLint + Prettier · npm. Polices Jost (titres) et Inter (texte).

Ajoutés au fil des fonctionnalités : React Hook Form, TipTap, signature_pad, et Radix UI au cas par cas pour les comportements accessibles (fenêtres, menus).

## Structure

```
src/
├─ app/            démarrage : providers, routeur, layouts (AppShell, PublicLayout)
├─ features/       une fonctionnalité = un dossier
│  └─ auth, organisation, members, roles, documents, editor, signature, submissions, verification
├─ shared/         ce qui sert partout : api (Axios), session, ui (composants), theme (sombre/clair),
│                  domain (rôles, types), hooks, utilitaires, env
├─ locales/        fr.json + fonction t()
└─ styles/         Tailwind et variables de thème (modes sombre et clair)
```

Forme conseillée d'une fonctionnalité :

```
features/<nom>/
├─ api/          appels + hooks TanStack Query
├─ components/   composants propres à la fonctionnalité
├─ pages/        écrans reliés au routeur
├─ schemas.ts    Zod
└─ index.ts      seule porte d'entrée publique
```

## Règles (vérifiées par ESLint)

1. Une fonctionnalité n'importe une autre que par son `index.ts` (`@/features/auth`, jamais `@/features/auth/api/...`).
2. `shared` n'importe ni fonctionnalité ni `app`. Une fonctionnalité n'importe pas `app`.
3. Dans une fonctionnalité, on importe ses propres fichiers en relatif.

## Conventions

- **Mobile d'abord.** On construit pour petit écran, puis on élargit avec `md:`.
- **Textes en français dans `locales/fr.json`**, appelés avec `t('clé')`. Les clés sont vérifiées à la compilation.
- **Thème** : deux modes (sombre vert, clair) définis par des variables dans `src/styles/index.css`. Jamais de couleur en dur : utiliser les classes de tokens (`bg-background`, `bg-surface`, `border-border`, `text-muted`, `bg-primary`, `text-primary-text`…). Le mode est choisi avec `<ThemeSwitcher />`.
- **Chemins** : alias `@/` pour `src/`.

## Client API (`src/shared/api`)

- `client.ts` : instance Axios `apiClient` (baseURL `<VITE_API_URL>/api`, cookie de session, jeton CSRF lu dans le cookie `nexus_csrf` et renvoyé dans l'en-tête `X-CSRF-Token`).
- `csrf.ts` : `ensureCsrfCookie()` (`GET /api/auth/csrf`), à appeler avant la première requête qui modifie des données (connexion, etc.).
- `interceptors.ts` : 403 avec `code: "csrf_invalid"` → renouvelle le jeton CSRF et rejoue la requête une fois ; 401 → appelle le handler enregistré avec `setUnauthorizedHandler` ; toute autre erreur devient une `ApiError`.
- `errors.ts` : `ApiError` (`kind`, `status`, `code` métier, `fieldErrors` tirés des 422 de FastAPI) et `toApiError()`.

Contrat d'erreur de l'API (détail dans `nexus_backend/docs/contrat-api.md`) : `{ "detail": "message", "code": "..." }`, ou pour une 422 `{ "detail": [{ "loc": ["body", "email"], "msg": "..." }] }`, transformé en `fieldErrors = { email: ["..."] }`.

Les composants et hooks importent depuis `@/shared/api` : `import { apiClient, ApiError } from '@/shared/api'`.

## Session (`src/shared/session`)

- Le compte connecté vient de `GET /api/auth/me`. `useCurrentUser()` et `useCurrentOrganisation()` le donnent dans les espaces connectés ; `useSession()` ailleurs (`null` si personne n'est connecté).
- `app/layouts/RequireSession.tsx` protège `/app` et `/admin` : sans session, retour à la connexion, puis à la page demandée. Une réponse 401 ramène aussi à la connexion.
- Formulaires : React Hook Form + Zod ; `applyApiError()` (`shared/lib/formErrors.ts`) place les erreurs 422 sous les champs, les autres en tête du formulaire.
- Tous les écrans utilisent l'API ; il ne reste aucune donnée de démo. La vérification publique (`/verification`) est accessible sans connexion et calcule l'empreinte du fichier dans le navigateur. Voir `nexus_backend/docs/plan-taches.md`.
- La signature est tracée sur un `<canvas>` natif, sans bibliothèque : `features/signature/components/SignaturePad.tsx`.

## Environnement

Variables dans `.env` (modèle : `.env.example`) :

- `VITE_API_URL` : URL de l'API. Vide en local : Vite redirige `/api` vers `VITE_PROXY_TARGET` (par défaut `http://localhost:8000`), donc pas de CORS en développement.
- `VITE_APP_NAME` : nom affiché dans l'en-tête.

## Ajouter une fonctionnalité

1. Compléter `features/<nom>/` et exporter l'essentiel dans son `index.ts`.
2. Ajouter la route dans `app/router/index.tsx` (chargée à la demande).
3. Ajouter l'entrée de menu dans `app/layouts/navigation.ts` et ses textes dans `locales/fr.json`.
