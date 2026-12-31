# Lot 8 : modèles généraux (YAML), gabarits Word et rédaction par IA

Date : 31 décembre 2026. Branche : `feature/rezah`, non commitée.

## Résultat

Deux mots, deux choses distinctes :

- le **modèle** est un fichier YAML, le même pour toutes les organisations. Il fixe le questionnaire, les rubriques et les consignes de rédaction d'un type de document (DPJ, RMC, RPJ, PRO). Le Super Admin le téléverse, le télécharge, le remet en service ou le supprime depuis la page « Modèles » ;
- le **gabarit** est le Word de sortie propre à chaque organisation (l'ancien « modèle Word »). Le SG l'importe dans Configuration › Gabarits Word et pendant l'onboarding.

Un document fige à sa création la version du modèle **et** celle du gabarit. Le questionnaire suit le YAML (décision D10). Il comprend des textes courts et longs, des nombres, des dates, des heures et des tableaux, avec une aide sous chaque question et une longueur minimale. Le RPJ est prérempli depuis le DPJ du projet. Le brouillon est rédigé par Claude Sonnet 5.6 (décision D9, qui remplace D6) à partir des seules réponses. Les tableaux ne passent pas par l'IA : ils sont recopiés des réponses, à l'écran et dans le Word, sous forme de vrais tableaux. La procuration est construite à partir des champs et du texte fixe du modèle PRO.

Comme validé (D11, option A), la migration supprime les documents existants, qui sont des données de test.

## Backend

| Fichier | Rôle |
| --- | --- |
| `app/models/general_model.py` (nouveau) | Table `general_models` |
| `app/models/general_models.py` (nouveau) | Lecture et contrôle du YAML (`parse_model`), publication, remise en service, suppression |
| `app/models/answers.py` (nouveau) | Contrôle des réponses par type, questions manquantes, mise en forme (dates, heures, tableaux) |
| `app/models/drafting.py` (nouveau) | Rubriques incluses, consigne envoyée à l'IA, contenu des rubriques |
| `app/core/ai.py` (nouveau) | Appel à l'API Anthropic, avec réponse JSON structurée et repli côté serveur |
| `app/controllers/model_controller.py` (nouveau) | `/admin/models` (Super Admin) |
| `app/seeders/general_models_seeder.py` (nouveau) | Publie les 4 YAML de `app/seeders/general_models/` si le type n'a pas encore de modèle actif |
| Migration `c7e1a2b4d6f8` (nouvelle) | Voir « Base de données » |
| `app/models/documents.py` | Création (modèle et gabarit obligatoires), réponses par code, préremplissage du RPJ, rédaction par IA |
| `app/models/word.py` | Rubriques en liste, tableaux Word, placement d'une rubrique à sa balise (D12) |
| `app/models/proxies.py` | Réécrit : champs et texte fixe du modèle PRO |
| `app/models/templates.py`, `template.py`, vues et contrôleurs | Le gabarit n'a plus de questions |
| `tests/test_models.py` (nouveau), `tests/test_documents.py` (réécrit), `test_signature.py`, `test_public.py`, `test_configuration.py`, `test_database.py` | Adaptés au nouveau fonctionnement |

Nouvelles dépendances : `anthropic==2.25.0` et `PyYAML==6.0.5`.

Nouvelles variables d'environnement :

| Variable | Valeur par défaut |
| --- | --- |
| `ANTHROPIC_API_KEY` | aucune ; à mettre seulement dans `.env` |
| `ANTHROPIC_MODEL` | `claude-sonnet-5-6` |
| `ANTHROPIC_EFFORT` | `medium` |
| `ANTHROPIC_TIMEOUT` | `120` secondes |

Les variables sont ajoutées sans valeur dans `.env.example`.

### Base de données (migration `c7e1a2b4d6f8`)

Ce que fait la migration, dans l'ordre :

1. Elle supprime les documents, avec leurs revues, signatures, versions, réponses et rubriques, ainsi que les compteurs de référence.
2. Elle crée `general_models`. Il ne peut y avoir qu'une version active par type.
3. Elle ajoute `document_versions.model_id`, obligatoire.
4. Dans `document_answers`, `question_id` devient `question_code`, et `value` passe en JSONB pour pouvoir contenir un tableau.
5. Elle ajoute `document_sections.code`.
6. Elle supprime `template_questions` et l'enum `answer_type`.

Le retour arrière (`downgrade`) est écrit. Il est exercé par la suite de tests, qui fait montée, descente et montée.

Schéma détaillé : `nexus_backend/docs/architecture-bdd.md`.

### Règles appliquées

- **YAML** : le fichier refusé l'est avec un message qui dit où se trouve l'erreur, par exemple « Question « DP-01 » : … » ou « ligne 12 ». Le fichier fait au plus 200 Ko et doit être en UTF-8. Les points contrôlés :
  - les codes sont uniques ;
  - chaque `feeds` pointe vers une rubrique existante ;
  - les types de réponse sont connus ;
  - les colonnes des tableaux sont valides ;
  - `prefill_from` est cohérent ;
  - `show_if` doit valoir `null`.
- **Versions de modèle** : une version utilisée par un document ne peut pas être supprimée (409 `model_in_use`). Si on supprime la version active, la plus récente des autres reprend sa place.
- **Création d'un document** : elle est refusée sans modèle publié (409 `model_missing`) et sans gabarit (409 `template_missing`).
- **Réponses** : elles sont contrôlées selon leur type. Un tableau est limité à 50 lignes et 500 caractères par cellule. L'heure « 9h » est enregistrée comme « 09:00 ».
- **Rédaction** :
  - elle est **refusée** (422, une erreur par question) tant qu'une question obligatoire est vide ou trop courte. Les questions concernées sont signalées dans le questionnaire. C'est un changement par rapport au lot 5, où une réponse manquante devenait seulement « [à compléter : …] » ;
  - l'IA ne rédige que les rubriques que l'auteur n'a pas corrigées ;
  - si l'IA est indisponible, rien n'est modifié et la réponse est un 503 `ai_unavailable`, avec un message en français.
- **Procuration** : le journal ne garde que la liste des champs remplis, jamais leurs valeurs.

## Frontend

| Fichier | Rôle |
| --- | --- |
| `features/platform/pages/ModelsPage.tsx` (nouveau), `api.ts`, `types.ts` | Page « Modèles » du Super Admin (`/admin/modeles`, entrée de menu « Modèles ») : une carte par type, version active, historique, téléverser, télécharger le YAML, remettre une version en service, supprimer avec confirmation. Une erreur de YAML s'affiche telle que l'API la renvoie |
| `features/documents/components/QuestionnaireStep.tsx` | Questions regroupées par rubrique, aide, longueur minimale, badge « Repris du DPJ », saisie des heures, éditeur de tableaux (ajouter et retirer des lignes), erreurs de rédaction affichées sous chaque question |
| `features/documents/components/DraftStep.tsx`, `DocumentPaper.tsx` | Rubriques en liste, tableaux en lecture seule sous le texte |
| `features/documents/components/ProxyForm.tsx` | Réécrit : champs du modèle PRO, aperçu avec le texte fixe |
| `features/documents/components/TemplateCard.tsx`, `pages/StartDocumentPage.tsx` | Gabarit et version du modèle affichés ; création bloquée sans modèle publié |
| `features/configuration/components/TemplateVersionDialog.tsx`, `TemplatesTab`, `OnboardingSteps.tsx` | Le Word seul, sans éditeur de questions, avec le mot « gabarit ». L'onglet et l'étape d'onboarding s'appellent désormais `gabarits` |
| `features/supervision/*` | Examen et archives affichent les tableaux (`toPaper`) |
| `locales/fr.json` | Nouveaux textes, ceux devenus inutiles retirés |

## Vérifications

| Vérification | Résultat |
| --- | --- |
| `tsc -b`, `eslint`, `prettier --check` | OK |
| `npm run build` | OK |
| pytest, dernier passage complet | 172 réussis, 1 échec : un texte attendu dans `test_signature` |
| pytest, après correction de ce test | 61 réussis sur `test_documents`, `test_signature`, `test_public` et `test_models` |
| Relance complète de pytest après le travail sur le frontend | **impossible** : PostgreSQL ne tourne pas sur la machine (port 5432 fermé, aucun service ni processus `postgres`). Les 181 tests sont en erreur de connexion, pas en échec |

Les tests n'appellent jamais la vraie API Anthropic : la clé est vidée et la rédaction est simulée. Ils n'envoient rien non plus sur Cloudinary.

## Choix à connaître

- Le type d'un modèle vient du fichier lui-même (`document_type`), pas de l'endroit où on le dépose. Pour modifier un modèle, on télécharge son YAML, on le corrige, puis on le téléverse : cela crée une nouvelle version.
- Le seeder ne remplace jamais une version publiée depuis l'interface. Il ne publie un fichier que pour un type qui n'a encore aucun modèle actif.
- La rédaction se fait en un seul appel par document, avec une réponse JSON contrainte : une clé par rubrique. Les réponses sont transmises comme des données, et la consigne interdit d'inventer.
- Une rubrique est placée à sa balise si le gabarit contient `{{<word_block>}}`, sinon dans `{{corps}}` (D12).

## Ce qui n'a pas été vérifié ou reste à faire

1. **À faire dès que PostgreSQL est relancé** :
   - relancer toute la suite pytest ;
   - appliquer la migration à la base de dev (`alembic upgrade head`). Elle **supprime les documents de dev**, comme validé en D11 A ;
   - lancer les seeders (`python -m app.seeders`).
2. **Le vrai appel à l'API Anthropic n'a jamais été fait.** La clé est présente dans `.env` : seule sa longueur a été contrôlée, sa valeur n'a jamais été affichée. Le premier brouillon rédigé pour de vrai servira de test : qualité du texte, durée (souvent 20 à 60 secondes) et coût.
3. Aucun contrôle de bout en bout dans le navigateur pour ce lot : il demande la base.
4. Le Word produit n'a pas été ouvert dans Microsoft Word. Les tests vérifient le XML : tableaux, puces, placement des rubriques.
5. Pas encore pris en charge :
   - `evaluate` est gardé mais ignoré ;
   - `show_if` est refusé s'il n'est pas `null` ;
   - `organisation_coordonnees` reste vide dans la procuration, faute de champ pour la renseigner ;
   - `word_template` est ignoré.
6. Les fichiers des signatures supprimées par la migration restent dans le stockage de dev.
7. ruff n'est pas installé dans l'environnement Python : le backend n'a pas été passé au lint. Deux imports inutilisés repérés à la main dans `app/views/public.py` ont été retirés.
8. Suite prévue : lot 9, l'éditeur TipTap (gras, italique, souligné, listes) avec la mise en forme reportée dans le Word.
