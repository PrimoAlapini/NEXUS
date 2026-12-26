# Lot 5 : documents, du contexte au brouillon validé

Date : 26 décembre 2026. Branche : `feature/rezah`, non commitée.

## Résultat

Un Directeur de projet ou un officier crée un document à partir du modèle Word actif de son organisation. Il répond au questionnaire, en plusieurs fois s'il le veut. NEXUS rédige un brouillon à partir des réponses, que l'auteur corrige librement, puis il valide le texte.

Critère de fin du lot vérifié par les tests et dans le navigateur : un DPJ passe de `draft` à `ready`.

La liste « Mes documents », la page d'un document et l'accueil (documents récents, nombre de brouillons, nombre de modèles) lisent maintenant l'API.

## Base de données

Migration `a3c5e7d9f1b2` : colonne `document_sections.generated_body`, le texte tel que NEXUS l'a rédigé. Sans elle, impossible de savoir si l'auteur a corrigé une partie, et donc de respecter la règle « ne jamais réécrire ses corrections ».

La migration a été appliquée à la base de développement (`nexus`) et à la base de test.

## Backend

| Fichier | Rôle |
| --- | --- |
| `app/models/documents.py` (nouveau) | Liste, création selon le type, réponses, rédaction, corrections, validation, retour au brouillon, suppression |
| `app/views/documents.py` (nouveau) | `DocumentSummary`, `DocumentDetail` et formats d'entrée |
| `app/controllers/document_controller.py` (nouveau) | 11 routes (voir `docs/contrat-api.md`, « Documents ») |
| `app/models/document.py` | Colonne `generated_body` |
| `app/models/journal.py` | Le journal accepte un document comme cible |
| `tests/test_documents.py` (nouveau) | 16 tests |

### Règles appliquées

- **Droits** :
  - DPJ et RPJ demandent le rôle de Directeur de projet, le RMC celui d'officier ;
  - un compte ne voit que ses documents : les brouillons restent privés, même pour le SG.
- **Préalables** : l'onboarding doit être terminé, ce que l'API contrôle maintenant aussi (409 `onboarding_incomplete`). Il faut aussi un mandat actif et un modèle actif pour le type (409 `template_missing`).
- **Modèle figé** : chaque version garde le modèle avec lequel elle a été créée. Publier une nouvelle version du modèle ne change pas les documents existants.
- **Contexte selon le type** :
  - DPJ : nom, date prévue, commission facultative du mandat actif ;
  - RMC : une commission de l'officier et un mois, pas un mois futur, un seul rapport par commission et par mois (409 `report_exists`) ;
  - RPJ : un des DPJ de l'auteur.
  - Les titres du RMC et du RPJ sont calculés.
- **Réponses** : contrôlées selon le type (une ligne, texte long, nombre, date). Seules les réponses envoyées changent, et une réponse vide est effacée.
- **Rédaction (D6, sans IA)** :
  - une partie par rubrique, titrée « I. », « II. »… ;
  - une réponse obligatoire manquante donne « [à compléter : question] » ;
  - une réponse facultative vide est omise.
- **Corrections de l'auteur** :
  - les titres sont verrouillés ;
  - rédiger à nouveau après avoir changé des réponses ne réécrit que les parties non corrigées ;
  - les parties corrigées sont signalées (`edited`).
- **Texte validé** (`ready`) : plus rien ne change tant que l'auteur ne revient pas au brouillon (409 `document_locked`).
- **Suppression** : réelle, pour un document jamais signé. Elle est refusée pour un DPJ sur lequel porte un rapport de projet (409 `document_in_use`).

## Frontend

- `features/documents/api.ts` et `types.ts` : requêtes et mutations. Le statut `to_correct` de l'API devient `toCorrect` à un seul endroit.
- **Démarrage** :
  - champs selon le type, avec les vraies commissions (mandat actif pour un DPJ, celles de l'officier pour un RMC) et les vrais projets pour un RPJ ;
  - la carte du modèle affiche le modèle actif, et sans modèle elle prévient puis bloque la création ;
  - les erreurs de l'API s'affichent sous les champs.
- **Questionnaire** : questions du modèle figé, champ adapté au type de réponse, « Enregistrer et reprendre plus tard », erreurs sous la question concernée. S'il existe déjà un brouillon, la page explique que les corrections seront gardées.
- **Brouillon** :
  - chaque correction s'enregistre seule après une courte pause ;
  - un badge indique l'état : Enregistré, Enregistrement…, Non enregistré ;
  - « Modifier les réponses » ramène au questionnaire ;
  - la validation passe par une confirmation qui compte les mentions « à compléter ».
- **Texte validé** : aperçu sur la feuille, avec « Revenir au brouillon ».
- **Commun** : historique des versions et suppression avec confirmation.
- **Liste et accueil** : données réelles, filtres envoyés à l'API. Le sélecteur d'état de démonstration est retiré de ces pages.
- **Données de démo restantes** : `demo.ts` ne garde que ce qu'utilisent encore les écrans du lot 6 (signature, examen, archives) et la procuration (lot 7).

## Vérifications

| Vérification | Résultat |
| --- | --- |
| `pytest` (base `nexus_test`) | **136 réussis** (120 après le lot 4) |
| `alembic check` après la migration | aucun écart entre les modèles et la base |
| `tsc -b`, `eslint .`, `prettier --check`, `npm run build` | OK |
| Parcours navigateur (Edge, Playwright, base de test remise à zéro) : import des modèles, DPJ créé, réponses enregistrées puis reprises, nombre refusé, brouillon rédigé, correction enregistrée automatiquement et retrouvée après rechargement, nouvelle rédaction qui garde la correction, validation, retour au brouillon, nouvelle validation, RPJ sur ce projet, suppression, RMC et refus du doublon, brouillon invisible pour le SG, DPJ fermé à un simple membre | **42/42**, aucune erreur serveur ni JavaScript |
| Largeur téléphone (375 px) : liste, page du document, démarrage, accueil | aucun débordement |

Le premier passage a donné 38/42 :
- deux échecs venaient du script ;
- une rubrique facultative laissée vide affichait « [à compléter] » : elle reste maintenant vide ;
- un document supprimé réapparaissait un instant dans la liste : il en est retiré tout de suite.

## Ce qui n'a pas été vérifié ou reste à faire

- **Signature** (lot 6) : le bouton « Signer et soumettre » est désactivé, avec une infobulle « disponible prochainement ». Les pages de signature, d'examen et d'archives restent des maquettes.
- **Nombre « à valider » de l'accueil du SG** : encore une donnée de démo, la file arrive au lot 6.
- **Contexte non modifiable** : le titre d'un DPJ, sa date prévue et sa commission ne se changent pas après la création. À ajouter si besoin.
- **Rapport de projet** : il peut porter sur n'importe quel DPJ de l'auteur, même non signé. Au lot 6, il faudra peut-être exiger un DPJ archivé.
- **Document d'un officier** : un officier qui perd sa commission garde l'accès à ses rapports mensuels déjà créés. C'est voulu : ce sont ses documents.
- **Corrections tapées pendant un enregistrement** : elles repartent avec l'enregistrement suivant. Le cas a été traité dans le code mais pas testé en simulant un réseau lent.
