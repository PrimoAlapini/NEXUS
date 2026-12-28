# NEXUS : plan des tâches backend

> Statut : **validé** le 17 décembre 2026. Lots 0 à 7 terminés ; prochain : lot 8.
> Compte rendu de chaque lot : dossier `rapports/` à la racine du projet.
> Références : [architecture-bdd.md](./architecture-bdd.md) (schéma), [contrat-api.md](./contrat-api.md) (contrat avec le frontend).

Chaque lot livre des routes testées **et** les écrans correspondants branchés sur l'API. Les noms de routes sont des propositions ; toutes sont sous `/api`.

---

## 1. Décisions

| # | Question | Proposition | Lot | Réponse |
| --- | --- | --- | --- | --- |
| D1 | Quel service envoie les e-mails ? | SMTP réglé dans `.env` ; en local, le lien s'affiche dans la console | 1 | Validé |
| D2 | Durée d'une session ? | 7 jours, prolongée à chaque utilisation | 1 | Validé |
| D3 | Un SG peut-il nommer un autre SG ? | Oui, avec toujours au moins un SG actif par organisation | 4 | Validé |
| D4 | Supprimer une commission déjà utilisée par un document ? | Refusé, avec un message clair | 3 | Validé |
| D5 | Les modèles importés pendant l'onboarding n'ont pas de questions. Que faire ? | Questions par défaut pour chaque type, modifiables ensuite par le SG | 3 | Validé |
| D6 | Comment le brouillon est-il rédigé ? | Assemblage des réponses par rubrique, sans IA. Une IA pourrait être ajoutée plus tard | 5 | Validé |
| D7 | « Créer une nouvelle version » : à partir de quels statuts ? | `to_correct` et `archived`, pas `submitted` | 6 | Validé |
| D8 | Un SG peut-il valider son propre document ? | Oui, avec une trace dans `audit_logs` | 6 | Validé |

Éléments à fournir :

- [x] une `DATABASE_URL` valide dans `.env` (lot 0) ;
- [x] les clés Cloudinary (lot 3), dépôt vérifié le 26 décembre 2026 ;
- [ ] les modèles Word de la JCI, avec la balise `{{corps}}` (lots 3 et 6), et les questions de chaque type.

---

## 2. Lots

### Lot 0 : base de données

- [x] Modèles, migration initiale et seeders écrits
- [x] Appliquer la migration, puis `alembic check`
- [x] Lancer les seeders deux fois, pour vérifier qu'ils ne créent pas de doublons
- [x] Tester le retour arrière et les contraintes sur une base de test séparée

**Terminé quand** : la base contient JCI Cotonou Etoile et ses 9 commissions, et `/api/health` répond `database: "ok"`.

### Lot 1 : authentification et socle

- [x] Tests automatisés (pytest) sur une base de test
- [x] Erreurs métier au format `{ detail, code }` ; messages de validation en français
- [x] Contrôle CSRF : `GET /auth/csrf` et vérification sur `POST`, `PUT`, `PATCH`, `DELETE`
- [x] `POST /auth/login`, `POST /auth/logout`, `GET /auth/me` (compte, rôles calculés, organisation, commissions)
- [x] Refuser la connexion si le compte ou l'organisation est désactivé ou supprimé
- [x] Limiter les tentatives de connexion
- [x] Activation : lire une invitation, puis choisir nom et mot de passe (lien de 7 jours, utilisable une fois)
- [x] Mot de passe oublié (lien de 60 minutes, réponse identique si le compte n'existe pas) et réinitialisation
- [x] `PUT /auth/password` depuis le profil ; ferme les autres sessions
- [x] Contrôle d'accès par rôle et par organisation, réutilisable dans tous les contrôleurs
- [x] Envoi d'e-mails et écriture dans `audit_logs`
- [x] Frontend : connexion, activation, mot de passe, profil ; vrai compte à la place du profil de démo

**Terminé quand** : chaque compte des seeders se connecte ou est refusé comme prévu, et voit son espace.

### Lot 2 : Super Admin

- [x] `GET /admin/organisations` et `GET /admin/organisations/{id}` (statut, SG, nombre de membres et de documents signés)
- [x] `POST /admin/organisations` : crée l'espace et invite le SG
- [x] Renvoyer l'invitation du SG
- [x] Désactiver (ferme les sessions de ses membres), réactiver, supprimer logiquement
- [x] Frontend : écrans `/admin`

**Terminé quand** : une organisation créée par le Super Admin a un SG qui active son compte.

### Lot 3 : onboarding et configuration

- [x] `GET /organisation` et `PUT /organisation` (identité, devise, vocabulaire)
- [x] Envoi de fichiers vers Cloudinary (dossier local hors production), avec contrôle du type et de la taille ; logo de 512 Ko au plus
- [x] Mandats : lister, créer, activer ; refuser deux noms donnant le même code de référence
- [x] Types de réunion : lire et remplacer la liste
- [x] Commissions d'un mandat : lister, enregistrer (ajout, nom, ordre, suppression), recopier celles d'un autre mandat ; doublons refusés sans tenir compte des majuscules
- [x] Modèles Word : importer une version, vérifier `{{corps}}`, régler les questions
- [x] `GET /onboarding` (étape en cours) et `POST /onboarding/complete` : exige l'identité, un mandat actif et au moins une commission ; modèles et membres peuvent attendre
- [x] Bloquer la création de documents tant que l'onboarding n'est pas terminé (écrans, et `POST /documents` depuis le lot 5)
- [x] Frontend : `/app/demarrage` (étapes 1 à 5) et `/app/configuration`

**Terminé quand** : un nouveau SG configure son espace et retrouve ses données après déconnexion.

### Lot 4 : membres et affectations

- [x] `GET /members` avec recherche
- [x] Inviter une ou plusieurs adresses (avancé au lot 3), renvoyer une invitation
- [x] Désactiver, réactiver, supprimer logiquement ; modifier le rôle de SG
- [x] Affectations du mandat : officier de chaque commission, Directeurs de projet
- [x] Frontend : `/app/membres`, `/app/affectations`, étape 5 de l'onboarding

**Terminé quand** : nommer un officier lui ouvre le rapport mensuel de ses seules commissions.

### Lot 5 : documents, du contexte au brouillon validé

- [x] `GET /documents` (filtres : type, titre) et `GET /documents/{id}` avec l'historique des versions
- [x] `POST /documents` : contexte selon le type, droits selon le rôle, modèle actif figé ; un seul RMC par commission et par mois
- [x] Enregistrer les réponses, reprendre plus tard
- [x] Rédiger le brouillon ; réponse manquante → « [à compléter : …] »
- [x] Modifier le texte (titres verrouillés) sans jamais réécrire les corrections de l'auteur
- [x] Valider le brouillon, revenir au brouillon
- [x] Supprimer son propre brouillon jamais signé
- [x] Frontend : accueil, liste, démarrage, questionnaire, brouillon

**Terminé quand** : un DPJ passe de `draft` à `ready`.

### Lot 6 : signature, validation et archives

- [x] Générer le Word à partir du modèle (balises, texte, signature)
- [x] `POST /documents/{id}/sign` : tracé, consentement, référence, code de vérification, empreinte, fichier en accès protégé ; rien n'est enregistré si une étape échoue
- [x] Télécharger le Word signé, avec contrôle des droits
- [x] File « À valider » du mandat actif, la plus ancienne soumission en premier
- [x] Archiver, ou renvoyer avec un motif obligatoire
- [x] Créer la version suivante
- [x] Archives : toutes les versions archivées, visibles par tous les membres
- [x] Prévenir par e-mail l'auteur (décision) et le SG (soumission)
- [x] Frontend : signature, reçu, examen, archives

**Terminé quand** : un document est signé, renvoyé, corrigé, signé en v2, puis archivé.

### Lot 7 : procuration et vérification publique

- [x] `POST /proxies` : renvoie le Word, sans enregistrer de document
- [x] `GET /verification/{code}` sans connexion : jamais le contenu du document, signale une version remplacée, nombre d'appels limité
- [x] Vérification par fichier : comparer l'empreinte SHA-256, sans conserver le fichier
- [x] Frontend : procuration et `/verification`

**Terminé quand** : le code d'un Word signé est reconnu, et un fichier modifié est signalé.

### Lot 8 : mise en production

- [ ] Rôle PostgreSQL dédié à l'API, à la place du compte administrateur `postgres`
- [ ] Régler un vrai serveur SMTP et vérifier la réception des e-mails
- [ ] Transmettre la vraie adresse IP des visiteurs à l'API derrière le proxy (les limites de tentatives en dépendent)
- [ ] Nettoyer les sessions et jetons expirés
- [ ] Journaux d'erreurs, sauvegardes de la base, cookies `Secure`
- [ ] Vérifications automatiques à chaque pull request (tests, types, lint)
- [ ] Hébergement et déploiement (à choisir)
- [ ] Retirer les données et sélecteurs de démo du frontend (fait au lot 7 : il n'en reste plus ; à revérifier avant la mise en ligne)

---

## 3. Ordre et dépendances

Les lots se suivent de 0 à 8, car chacun s'appuie sur le précédent. Deux exceptions :

- le lot 2 peut passer après le lot 4, puisque les seeders fournissent déjà une organisation ;
- la procuration (lot 7) peut être avancée dès que la génération du Word (lot 6) est prête.

## 4. Hors périmètre

Non prévu tant que ce n'est pas demandé : compte rattaché à plusieurs organisations, export PDF, signature électronique certifiée, application mobile.
