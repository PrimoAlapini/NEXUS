# Commandes NEXUS frontend (npm)

## 0. Prérequis

```bash
node -v    # 20.19 ou plus (22 recommandé, voir .nvmrc)
npm -v     # 10 ou plus
```

Avec nvm : `nvm use` choisit la version de `.nvmrc`.

## 1. Récupérer le projet

```bash
git clone <url-du-dépôt> nexus_frontend
cd nexus_frontend
```

## 2. Installer les dépendances

Les versions sont figées dans `package-lock.json` : utiliser `npm ci` pour installer exactement les mêmes.

```bash
npm ci
```

## 3. Variables d'environnement

```bash
cp .env.example .env
```

En local, les valeurs par défaut suffisent (l'API FastAPI est attendue sur http://localhost:8000).

## 4. Vérifier que tout fonctionne

```bash
npm run lint
npm run typecheck
npm run build
```

## 5. Lancer en développement

```bash
npm run dev
```

Ouvrir http://localhost:5173 : l'en-tête « NEXUS » et la page d'accueil s'affichent. http://localhost:5173/health affiche la configuration chargée.

## 6. À installer plus tard, au moment où on en a besoin

```bash
# Formulaires et validation
npm install react-hook-form @hookform/resolvers

# Éditeur du brouillon
npm install @tiptap/react @tiptap/pm @tiptap/starter-kit @tiptap/extension-table

# Signature dessinée
npm install signature_pad

# État global léger (seulement si un vrai besoin apparaît)
npm install zustand

# Comportements accessibles sans style, au cas par cas (fenêtre, menu, onglets…)
npm install @radix-ui/react-dialog @radix-ui/react-dropdown-menu @radix-ui/react-tabs
```

## Récapitulatif des scripts

| Commande               | Rôle                                     |
| ---------------------- | ---------------------------------------- |
| `npm run dev`          | Serveur de développement (port 5173)     |
| `npm run build`        | Vérifie les types puis construit `dist/` |
| `npm run preview`      | Sert le build localement                 |
| `npm run typecheck`    | Vérification TypeScript                  |
| `npm run lint`         | ESLint (dont les règles d'imports)       |
| `npm run lint:fix`     | ESLint avec corrections automatiques     |
| `npm run format`       | Prettier, écrit les corrections          |
| `npm run format:check` | Prettier, vérifie sans modifier          |
