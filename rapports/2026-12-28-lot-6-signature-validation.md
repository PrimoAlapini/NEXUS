# Lot 6 : signature, validation et archives

Date : 28 décembre 2026. Branche : `feature/lot-6-signature` (créée depuis `feature/rezah`), non commitée.

## Résultat

L'auteur d'un document prêt le signe en traçant sa signature à l'écran. NEXUS génère alors le Word à partir du modèle de l'organisation et le dépose en accès protégé. Le document part ensuite au secrétariat. Le SG le retrouve dans **À valider**. Il l'archive, ou le renvoie avec un motif obligatoire. L'auteur crée alors la version suivante, la corrige et la signe de nouveau. Chaque membre consulte les versions archivées dans **Archives** et télécharge leur Word.

Critère de fin du lot vérifié par les tests et dans le navigateur : un document est signé, renvoyé, corrigé, signé en v2, puis archivé.

Les données de démo de la signature, de la supervision et des archives sont supprimées, ainsi que le nombre « à valider » de l'accueil. Il ne reste de la démo que la procuration et la vérification publique (lot 7).

Aucune migration : les tables `signatures` et `reviews` existaient depuis le lot 0.

## Backend

| Fichier | Rôle |
| --- | --- |
| `app/models/word.py` (nouveau) | Génération du Word : balises, texte par rubrique, bloc de signature avec le tracé, sans dépendance ajoutée |
| `app/models/signing.py` (nouveau) | Signature en une seule transaction, version suivante, droits de lecture des versions signées |
| `app/models/reviews.py` (nouveau) | File « À valider », décision du SG, archives |
| `app/views/reviews.py` (nouveau) | `SignedSummary`, `SignedDocument`, motif de correction |
| `app/controllers/review_controller.py` (nouveau) | `/submissions` (SG) et `/archives` (tout membre) |
| `app/controllers/document_controller.py` | Signature, version suivante, téléchargement du Word et du tracé |
| `app/views/documents.py` | Reçu, décision et `canCreateVersion` dans `DocumentDetail` ; format d'entrée de la signature |
| `app/core/storage.py` | Lecture d'un fichier protégé (lien Cloudinary signé, valable 5 minutes) et suppression |
| `app/core/mail.py` | E-mails de soumission (au SG) et de décision (à l'auteur) |
| `tests/test_signature.py` (nouveau) | 12 tests |

Le détail des routes est dans `docs/contrat-api.md`, section « Signature, validation et archives ».

### Règles appliquées

- **Signature** :
  - seul un texte validé (`ready`) se signe ;
  - le consentement est obligatoire et jamais pré-coché ;
  - le tracé doit être une vraie image PNG, de 300 Ko au plus.
- **Fonction du signataire**, vérifiée au moment de signer :
  - « Directeur de projet » pour un DPJ ou un RPJ ;
  - « {libellé de l'officier} · {commission} » pour un RMC, par exemple « Responsable · Communication et Marketing » avec le vocabulaire des seeders ;
  - un compte qui a perdu son rôle ne peut plus signer (403).
- **Référence et code** :
  - la référence est attribuée à la première signature, puis gardée par les versions suivantes ;
  - chaque version signée reçoit un nouveau code de vérification `XXXX-XXXX` ;
  - le code n'utilise ni 0, ni O, ni 1, ni I, pour éviter les confusions à la recopie.
- **Tout ou rien** : si une étape échoue (modèle illisible, Cloudinary indisponible…), rien n'est enregistré :
  - le numéro de référence n'est pas consommé ;
  - les fichiers déjà déposés sont retirés.
  - Un test le vérifie en faisant échouer le dépôt du Word après celui du tracé.
- **Concurrence** : le document est verrouillé pendant une signature, une décision ou la création d'une version. Deux actions simultanées ne peuvent pas se croiser.
- **Fichiers protégés** :
  - le Word signé et le tracé sont déposés en accès `authenticated` ;
  - l'API les relit et les renvoie après avoir contrôlé les droits ;
  - aucune adresse Cloudinary n'est jamais donnée au navigateur.
- **Qui lit quoi** :
  - l'auteur lit toutes ses versions ;
  - le SG lit toutes les versions signées ;
  - un membre lit les versions archivées ;
  - toute autre version répond 404.
- **File « À valider »** : versions soumises du mandat actif, la plus ancienne signature en premier.
- **Décision** :
  - le motif d'un renvoi est obligatoire ;
  - une version déjà décidée ne l'est pas une seconde fois (409 `already_reviewed`) ;
  - D8 : le SG peut valider son propre document, et le journal porte alors `own_document: true`.
- **Version suivante** (D7) :
  - elle se crée depuis `to_correct` ou `archived`, jamais depuis `submitted` ;
  - elle reprend le modèle figé, les réponses et le texte (corrections comprises) de la version précédente.
- **E-mails** :
  - chaque SG actif est prévenu d'une soumission, sauf le signataire lui-même ;
  - l'auteur est prévenu de la décision, avec le motif d'un renvoi, sauf s'il est le SG qui décide.
- **Journal** : `document.signed` (avec la référence et le code), `document.version_created`, `document.archived`, `document.correction_requested`.

### Le Word généré

Balises reconnues dans le corps, les en-têtes et les pieds de page, même découpées par Word :

- `{{corps}}` : le texte validé ;
- `{{titre}}`, `{{organisation}}`, `{{mandat}}`, `{{commission}}`, `{{version}}` : le contexte du document ;
- `{{reference}}`, `{{code}}`, `{{date}}`, `{{signataire}}`, `{{fonction}}` : la signature ;
- `{{signature}}` : la place du bloc de signature.

Sans `{{signature}}`, le bloc (« Signé par… », référence, code, lien de vérification et tracé) suit le texte. La mise en forme du paragraphe de chaque balise est gardée, et les titres des parties sont en gras.

## Frontend

- **Signature** (`/app/documents/:id/signer`) :
  - vraie zone de tracé au doigt, à la souris ou au stylet, avec « Effacer » ;
  - le bouton reste bloqué tant qu'il n'y a ni tracé ni consentement ;
  - message au secrétariat, aperçu du texte ;
  - un document qui n'est pas prêt renvoie à sa page.
- **Page d'un document** :
  - « Signer et soumettre » est actif ;
  - une fois signé : reçu (signataire, fonction, référence, code, date, empreinte), texte avec le bloc de signature et le tracé, Word à télécharger ;
  - renvoyé : le motif du secrétariat et « Commencer la correction » ;
  - archivé : la date de décision et « Créer une nouvelle version » ;
  - l'historique montre la date et le code de chaque version signée, avec son Word.
- **À valider** : vraie file, avec l'auteur et la date de signature, et le nom du mandat actif.
- **Examen** :
  - message au secrétariat, reçu, texte signé et Word ;
  - renvoi avec motif obligatoire, ou archivage confirmé, qui mène à la page de l'archive ;
  - une version déjà décidée s'affiche sans boutons.
- **Archives** :
  - recherche et filtre envoyés à l'API ;
  - une ligne par version archivée, avec l'auteur ;
  - la page d'une archive montre le reçu, le texte et l'historique des versions lisibles.
- **Accueil du SG** : nombre réel de documents à valider, ou « Aucun document à valider ».
- **Supprimés** :
  - `features/supervision/demo.ts`, `features/organisation/demo.ts` et `features/documents/components/DrawnSignature.tsx` (tracé d'exemple) ;
  - `features/documents/filter.ts` (filtre local, remplacé par l'API) ;
  - le sélecteur d'état de démo des pages À valider et Archives.
- `documents/demo.ts` ne garde que les types de réunion de la procuration (lot 7).

## Vérifications

| Vérification | Résultat |
| --- | --- |
| `pytest` (base `nexus_test`) | **148 réussis** (136 après le lot 5) |
| `tsc -b`, `eslint .`, `prettier --check`, `npm run build` | OK |
| Word généré ouvert dans **Microsoft Word 2010** (modèle créé avec Word : balises en gras, en-tête, `{{corps}}`) | ouvert sans réparation ; texte, en-tête et tracé corrects, export PDF relu |
| Parcours navigateur (Edge, Playwright, base de test remise à zéro) : signature bloquée sans tracé ou sans consentement, effacement du tracé, reçu et référence, tracé affiché, Word téléchargé, accueil du SG, file, examen, renvoi sans motif refusé puis envoyé, motif vu par l'auteur, version 2, nouvelle signature (même référence, nouveau code), historique, archivage, archives et recherche d'un simple membre, Word v1 refusé au membre, « À valider » fermé au membre, nouvelle version proposée après archivage | **40/40**, aucune erreur serveur ni JavaScript |
| Largeur téléphone (375 px) : page du document, signature, archive, file, examen, archives | aucun débordement ; signature tracée et transmise |
| E-mails (console de l'API) | soumission au SG, renvoi et archivage à l'auteur, avec les bons destinataires |
| Cloudinary avec les vraies clés : dépôt protégé d'un Word et d'une image, relecture par lien signé, suppression | relus à l'identique, puis supprimés |

Les 40 contrôles ont été atteints au troisième passage. Les deux premiers s'étaient arrêtés sur des défauts du script : un sélecteur trop large, et des libellés de recherche mal recopiés. L'application n'était pas en cause.

## Choix à connaître

1. **La version suivante garde le modèle de la précédente**, pas le modèle actif. Les réponses et le texte restent ainsi rattachés aux mêmes questions. Un nouveau modèle publié par le SG ne sert qu'aux nouveaux documents.
2. **Signer exige d'avoir encore le rôle.** Un officier qui a perdu sa commission garde l'accès à son rapport (lot 5), mais ne peut plus le signer comme officier.
3. **« Directeur de projet »** est écrit tel quel, sans accord. Les fonctions des officiers suivent le vocabulaire de l'organisation.
4. **La date de signature est celle du temps universel (UTC).** Une signature à 0 h 30 à Cotonou (UTC+1) porte donc la date de la veille.
5. **Un document peut avoir plusieurs versions archivées** : archivé en v1, puis repris et archivé en v3, par exemple. Les archives listent chaque version, comme prévu par la décision « toutes les versions archivées ».

## Ce qui n'a pas été vérifié ou reste à faire

- **Base de développement** : `nexus` est restée à la migration initiale, celle du lot 5 (`a3c5e7d9f1b2`) n'y est pas appliquée. Avant d'essayer l'application en local, lancer `alembic upgrade head` dans `nexus_backend`.
- **Cloudinary à travers les écrans** : le parcours navigateur a utilisé le stockage local. Cloudinary a été testé directement sur le module de stockage.
- **SMTP** : l'envoi réel des e-mails n'est pas testé, ils ont été lus dans la console (lot 8).
- **Vérification publique** : le code du reçu mène à `/verification`, qui reste une maquette jusqu'au lot 7. L'empreinte SHA-256 est déjà enregistrée pour la vérification par fichier.
- **Soumissions d'un ancien mandat** : la file ne montre que le mandat actif. Un document signé juste avant un changement de mandat se décide encore depuis son adresse (`/app/a-valider/{id}`), mais aucune liste ne le montre.
- **Modèles de la JCI** : les vrais modèles Word avec `{{corps}}` n'ont toujours pas été fournis. Les essais ont utilisé un modèle fait pour l'occasion.
- **Rapport de projet** : il peut toujours porter sur un DPJ non archivé (point ouvert au lot 5, non tranché).
- **Accessibilité** : le tracé se fait au pointeur seulement, il n'existe pas d'autre moyen de signer au clavier.
- **Rubrique facultative vide** : son titre apparaît dans le Word sans texte, comme dans l'aperçu (comportement du lot 5).
