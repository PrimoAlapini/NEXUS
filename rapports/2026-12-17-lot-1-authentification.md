# Rapport : base de test et authentification (lot 1)

**Date** : 17 décembre 2026
**Périmètre** : fin du lot 0 et lot 1 de [plan-taches.md](../nexus_backend/docs/plan-taches.md)

## 1. Résultat

L'authentification fonctionne de bout en bout, de l'écran à la base : connexion, déconnexion, activation d'un compte invité, mot de passe oublié, changement de mot de passe et profil. Le profil de démonstration est remplacé par le vrai compte connecté.

| Vérification | Résultat |
| --- | --- |
| Tests automatisés de l'API et de la base | 58 réussis sur 58 |
| Parcours dans un vrai navigateur (Edge) | 44 contrôles réussis sur 44 |
| Types, lint, format et build du frontend | sans erreur |
| Envoi d'e-mails par un vrai serveur SMTP | **non testé**, aucun serveur n'est configuré |

**Ce qui reste en démonstration** : documents, membres, affectations, configuration, archives et écrans du Super Admin. Ces pages s'ouvrent avec le vrai compte, mais leur contenu est encore fictif. Les lots 2 à 7 les brancheront.

## 2. Essayer

La base `nexus` est déjà prête.

```bash
# Terminal 1
cd nexus_backend
.venv\Scripts\activate
uvicorn app.main:app --reload --port 8000

# Terminal 2
cd nexus_frontend
npm run dev
```

Ouvrir `http://localhost:5173`. Mot de passe : `SEED_PASSWORD` du `.env` au moment des seeders, sinon `Nexus2026!`.

| Compte | Ce qui doit se passer |
| --- | --- |
| `nora@nexus.test` | Super Admin, arrive sur les organisations |
| `camille@jci-cotonou-etoile.test` | Secrétaire Générale et Directrice de projet |
| `yanis@jci-cotonou-etoile.test` | Officier de deux commissions |
| `lina@jci-cotonou-etoile.test` | Directrice de projet |
| `maya@jci-cotonou-etoile.test` | Membre |
| `hugo@jci-cotonou-etoile.test` | Refusé : compte désactivé |
| `louise@jci-cotonou-etoile.test` | Invitée, à activer avec la commande ci-dessous |

```bash
python -m app.commands.invite louise@jci-cotonou-etoile.test
```

Le lien d'activation s'affiche dans ce terminal. Celui du mot de passe oublié s'affiche dans la console de l'API.

## 3. Base de test

- Base `nexus_test` créée sur le même serveur. Les tests refusent de tourner sur une autre base : `nexus` n'est jamais touchée.
- À chaque lancement, la migration est appliquée, annulée, puis rejouée, et les seeders remplissent la base. Elle est vidée à la fin.
- Contrôlés ici : retour arrière de la migration, un seul mandat actif par organisation, contraintes des comptes et des documents, e-mail réutilisable après suppression, document signé impossible à supprimer, numérotation des références, seeders sans doublons.

## 4. Routes exposées

Toutes sous `/api`. Détail des corps, réponses et erreurs : [contrat-api.md](../nexus_backend/docs/contrat-api.md). Version interactive : `http://localhost:8000/api/docs`.

| Route | Rôle | Écran relié |
| --- | --- | --- |
| `GET /auth/csrf` | Jeton contre les requêtes venues d'un autre site | tous les formulaires |
| `POST /auth/login` | Connexion | `/connexion` |
| `POST /auth/logout` | Déconnexion | menu |
| `GET /auth/me` | Compte, rôles, organisation, mandat, commissions | `/app`, `/admin`, profil |
| `POST /auth/invitation` | Lire une invitation | `/activation` |
| `POST /auth/activation` | Activer le compte et se connecter | `/activation` |
| `POST /auth/password/forgot` | Demander un lien | `/mot-de-passe-oublie` |
| `POST /auth/password/check` | Vérifier le lien | `/reinitialisation` |
| `POST /auth/password/reset` | Choisir un nouveau mot de passe | `/reinitialisation` |
| `PUT /auth/password` | Changer son mot de passe | profil |

## 5. Choix de sécurité

- **Session** : cookie illisible par le JavaScript, 7 jours prolongés à l'usage. La base ne garde que l'empreinte des jetons de session et des liens.
- **Compte ou organisation désactivé** : connexion refusée, et une session déjà ouverte s'arrête à la requête suivante.
- **Adresses protégées** : connexion et mot de passe oublié ne révèlent pas si un compte existe.
- **Tentatives limitées** : 5 mots de passe faux en 15 minutes pour un e-mail et une adresse IP, 30 connexions ratées par adresse IP.
- **Liens à usage unique** : 7 jours pour l'activation, 60 minutes pour la réinitialisation. Un nouveau lien annule le précédent.
- **Changement de mot de passe** : les autres appareils sont déconnectés et un e-mail prévient le titulaire.
- **Journal** : connexions, échecs, activations et changements sont tracés dans `audit_logs`, sans mot de passe ni jeton.
- **Rôles** : calculés à chaque requête selon le mandat actif. Une nomination prend effet sans reconnexion.

## 6. Fichiers

### Backend (`nexus_backend`)

| Fichier | Contenu |
| --- | --- |
| `app/controllers/auth_controller.py` | Les routes d'authentification |
| `app/views/base.py`, `app/views/auth.py` | JSON reçu et renvoyé |
| `app/models/access.py` | Rôles et blocage d'un compte |
| `app/models/credentials.py` | Sessions, liens à usage unique, règles du mot de passe |
| `app/models/journal.py` | Journal et comptage des tentatives |
| `app/core/auth.py` | Compte connecté, contrôle des rôles |
| `app/core/csrf.py`, `cookies.py`, `errors.py`, `mail.py` | Protection CSRF, cookies, erreurs en français, e-mails |
| `app/core/config.py`, `.env.example` | Nouveaux réglages : session, SMTP, adresse du frontend |
| `app/commands/invite.py` | Envoi d'un lien d'activation |
| `tests/`, `pytest.ini`, `requirements-dev.txt` | Tests |

### Frontend (`nexus_frontend/src`)

| Fichier | Contenu |
| --- | --- |
| `shared/session/` | Compte connecté, disponible dans toute l'application |
| `app/layouts/RequireSession.tsx`, `useLogout.ts` | Accès aux espaces connectés, déconnexion |
| `features/auth/` | Appels à l'API, validation, cinq pages branchées |
| `shared/lib/formErrors.ts`, `shared/api/message.ts` | Erreurs de l'API sous les champs, messages en français |
| Menus, accueil et une vingtaine d'écrans | Vrai compte à la place du profil de démo |

**Supprimés** : `shared/demo/demoProfile.ts` et `app/demo/DemoProfileSwitcher.tsx`, le sélecteur de profil de démonstration. Pour changer de rôle, il faut maintenant se connecter avec un autre compte.

### Documentation

`contrat-api.md`, `plan-taches.md` et les deux `README.md` sont à jour.

## 7. Vérifications dans le navigateur

Faites sur `nexus_test`, API et frontend lancés pour l'occasion puis arrêtés :

- page protégée sans session : connexion demandée, puis retour à la page voulue ;
- champs vides, mauvais mot de passe et compte désactivé : message clair ;
- nom, organisation, mandat et commissions réels ; session gardée après rechargement ;
- un officier n'accède ni à la configuration ni à l'espace Super Admin ;
- changement de mot de passe : l'autre appareil est déconnecté ; un jeton CSRF perdu est renouvelé sans gêner l'utilisateur ;
- activation de Louise, puis lien refusé à la deuxième utilisation ;
- mot de passe oublié, lien reçu, nouveau mot de passe, connexion ;
- 16 pages de l'espace organisation ouvertes avec le compte de la SG, sans erreur JavaScript.

**Non vérifié dans le navigateur** : le message affiché quand l'API est arrêtée, l'affichage sur téléphone et les pages de l'espace Super Admin autres que la liste et le profil.

## 8. Limites et points à traiter

1. **SMTP** : à régler et à tester avant la mise en production (lot 8).
2. **Compte `postgres`** : l'API se connecte avec le compte administrateur du serveur. Un rôle dédié est ajouté au lot 8.
3. **Adresse IP derrière un proxy** : en production, l'hébergement devra transmettre la vraie adresse des visiteurs. Sinon, ils partageraient tous la même limite de tentatives. Ajouté au lot 8.
4. **Invitations** : elles passent par la commande `invite` jusqu'aux écrans des lots 2 et 4.
5. **Sessions et liens expirés** : refusés, mais pas encore effacés de la base (lot 8).

## 9. Suite

Lot 2 : espace Super Admin (créer une organisation, inviter son SG, désactiver, réactiver, supprimer). Il ne demande aucun élément supplémentaire. Le lot 3 aura besoin des **clés Cloudinary**.
