# Lot 7 : procuration et vérification publique

Date : 28 décembre 2026. Branche : `feature/lot-7-procuration-verification` (créée depuis `feature/lot-6-signature`), non commitée.

## Résultat

Un membre prépare une procuration pour une réunion : il choisit le bénéficiaire parmi les membres actifs, la réunion, la date, le lieu et l'étendue du pouvoir. NEXUS produit le Word à partir du modèle PRO de l'organisation et le télécharge aussitôt. Rien n'est enregistré comme document : la procuration se signe à la main.

N'importe qui, sans compte, vérifie un document signé sur `/verification` avec son code. Le lien imprimé dans le Word signé ouvre la page et lance la vérification directement. Le visiteur voit l'organisation, le type, la référence, le signataire, sa fonction et la date. Il ne voit jamais le titre ni le texte. Il peut aussi choisir le fichier Word qu'il a reçu : son empreinte est calculée dans le navigateur et comparée à celle du Word signé.

Critère de fin du lot vérifié par les tests et dans le navigateur : le code d'un Word signé est reconnu, et un fichier modifié est signalé.

Il ne reste plus aucune donnée de démo dans le frontend. Cela couvre déjà la dernière tâche du lot 8.

Aucune migration : la procuration n'a pas de table, et la vérification lit les signatures du lot 6.

## Backend

| Fichier | Rôle |
| --- | --- |
| `app/models/proxies.py` (nouveau) | Contrôles de la procuration, texte en français, Word à partir du modèle PRO |
| `app/models/verification.py` (nouveau) | Mise en forme du code, limite d'appels, recherche de la version signée |
| `app/views/public.py` (nouveau) | `ProxyInput`, `VerificationView` |
| `app/controllers/public_controller.py` (nouveau) | `POST /proxies` (connecté) et `GET /verification/{code}` (public) |
| `app/models/word.py` | Le générateur sert aussi à la procuration : la partie signature devient facultative (`WordContent`, `SignaturePart`) et des balises propres peuvent être ajoutées |
| `app/models/signing.py`, `tests/test_signature.py` | Adaptés au nouveau format du générateur |
| `tests/test_public.py` (nouveau) | 7 tests |

Le détail des routes est dans `docs/contrat-api.md`, section « Procuration et vérification publique ».

### Règles appliquées

- **Procuration** :
  - l'espace doit être configuré, et un modèle PRO doit être actif (409 `template_missing` sinon) ;
  - le bénéficiaire est un membre actif de la même organisation, et jamais soi-même ;
  - si l'organisation a des types de réunion, la réunion doit en être un ;
  - la date de la réunion ne peut pas être passée ;
  - le texte se termine par les mentions « Bon pour pouvoir » et « Bon pour acceptation du pouvoir », à écrire à la main ;
  - le fichier s'appelle `procuration-AAAA-MM-JJ.docx`, d'après la date de la réunion ;
  - seul le journal garde une trace (`proxy.generated`).
- **Balises propres à la procuration**, en plus de `{{corps}}` et du contexte : `{{mandant}}`, `{{mandataire}}`, `{{reunion}}`, `{{date_reunion}}`, `{{lieu}}`, `{{pouvoirs}}`, `{{date}}`.
- **Vérification** :
  - le code est accepté en minuscules, avec ou sans tiret, avec des espaces ;
  - un code inconnu répond 404 `code_not_found` ;
  - le titre et le texte du document ne sont jamais renvoyés ;
  - si une version signée plus récente existe, la réponse le dit (`replaced`, `latestVersion`).
- **Limite** : 30 vérifications par adresse IP en 15 minutes, puis 429 avec `Retry-After`. Chaque appel est journalisé (`verification.checked`), rattaché au document quand le code est reconnu.
- **Vérification par fichier** : l'empreinte SHA-256 est calculée dans le navigateur. Le fichier n'est jamais envoyé à l'API, donc jamais conservé.

## Frontend

- **Procuration** (page « Nouveau document », type PRO) :
  - bénéficiaires tirés des membres actifs, sans soi-même ;
  - types de réunion de l'organisation, ou champ libre s'il n'y en a pas ;
  - message et bouton bloqué s'il n'existe aucun modèle PRO ;
  - erreurs affichées sous les champs ;
  - le Word se télécharge, puis un message confirme qu'il est prêt.
- **Vérification** (`/verification`, sans connexion) :
  - `?code=` lance la vérification à l'ouverture ;
  - un code mal formé est signalé sous le champ, sans appel à l'API ;
  - le résultat montre l'organisation, le type, la référence, le signataire, la fonction et la date ;
  - un avertissement signale une version remplacée, avec le numéro de la dernière ;
  - le choix d'un fichier Word dit s'il est identique au Word signé, ou s'il a été modifié.
- Le code du reçu de signature (lot 6) mène à cette page.
- **Erreurs sur un téléchargement** : quand l'API répond par une erreur à une requête qui attendait un fichier, le JSON est relu pour afficher le bon message (`shared/api/interceptors.ts`).
- **Supprimés** : `features/documents/demo.ts`, `shared/demo/`, `shared/hooks/useDemoState.ts`, `shared/ui/DemoStateBar.tsx` et les textes `demo` des traductions.

## Vérifications

| Vérification | Résultat |
| --- | --- |
| `pytest` (base `nexus_test`) | **155 réussis** (148 après le lot 6) |
| `tsc -b`, `eslint .`, `prettier --check`, `npm run build` | OK |
| Word de la procuration ouvert dans **Microsoft Word 2010** | ouvert sans réparation ; texte, mandant, mandataire, réunion, date et mentions à signer corrects |
| Parcours navigateur (Edge, Playwright, base de test remise à zéro) : procuration bloquée sans modèle PRO, import du modèle, bénéficiaires et types de réunion, bouton bloqué sans bénéficiaire, Word téléchargé avec le bon nom, aucun document créé, lien du reçu, code mal formé, code en minuscules reconnu, aucun contenu affiché, fichier identique puis modifié, fichier jamais envoyé, code inconnu, ancien code après une v2 signée | **21/21**, aucune erreur serveur ni JavaScript |
| Largeur téléphone (375 px) : vérification et procuration | aucun débordement |

Le premier passage s'est arrêté au chargement de la première page : Vite préparait encore ses dépendances. Le second passage a réussi sans changement.

## Choix à connaître

1. **La procuration n'est pas un document NEXUS.** Elle n'a ni référence, ni code de vérification, ni signature électronique. Elle ne se vérifie donc pas sur `/verification`.
2. **Le modèle PRO suit les règles des autres modèles.** `{{corps}}` est obligatoire et reçoit tout le texte. Un modèle qui place les balises propres (`{{mandant}}`…) dans sa propre phrase peut garder un `{{corps}}` réduit à une ligne vide. Dans le parcours, le modèle d'essai contenait « version {{version}} » : la procuration affichait alors « version » sans numéro. Un vrai modèle PRO ne doit pas utiliser `{{version}}`.
3. **Une version remplacée reste reconnue.** Son code ne devient pas invalide : la page indique qu'une version plus récente existe, sans dire si elle est archivée.
4. **Les dates sont en temps universel (UTC)**, comme au lot 6 : « Fait le » et le refus d'une date passée suivent l'heure UTC.
5. **Un code mal formé compte dans la limite.** Le navigateur le refuse avant l'appel, mais un appel direct à l'API est compté comme les autres.

## Ce qui n'a pas été vérifié ou reste à faire

- **Base de développement** : `nexus` n'a toujours pas la migration du lot 5 (`a3c5e7d9f1b2`). Avant d'essayer l'application en local, lancer `alembic upgrade head` dans `nexus_backend`.
- **Adresse IP derrière un proxy** : la limite de vérifications se compte par adresse IP. En production, il faudra transmettre la vraie adresse du visiteur (lot 8), sinon tous les visiteurs partagent la même limite.
- **Modèle PRO de la JCI** : non fourni. Les essais ont utilisé le modèle d'essai du lot 6.
- **Cloudinary à travers les écrans** : le parcours a utilisé le stockage local, comme au lot 6.
- **Journal des vérifications** : il est enregistré, mais aucun écran ne le montre encore à l'organisation.
