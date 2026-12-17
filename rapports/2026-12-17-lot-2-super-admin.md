# Rapport : espace Super Admin (lot 2)

**Date** : 17 décembre 2026
**Périmètre** : lot 2 de [plan-taches.md](../nexus_backend/docs/plan-taches.md)

## 1. Résultat

Le Super Admin gère les organisations avec de vraies données : les consulter, en créer une, inviter son Secrétaire Général (SG), renvoyer l'invitation, désactiver, réactiver et supprimer. Le critère de fin du lot est atteint : une organisation créée depuis l'écran a un SG qui active son compte et entre dans son espace.

| Vérification | Résultat |
| --- | --- |
| Tests automatisés de l'API et de la base | 78 réussis sur 78, dont 20 nouveaux |
| Parcours du lot 2 dans un vrai navigateur (Edge) | 39 contrôles réussis sur 39 |
| Parcours du lot 1, relancé | toujours réussi |
| Types, lint, format et build du frontend | sans erreur |
| Envoi d'e-mails par un vrai serveur SMTP | **non testé**, aucun serveur n'est configuré |

Aucune migration : le schéma de la base n'a pas changé.

## 2. Essayer

1. Lancer l'API et le frontend (voir les `README.md`).
2. Se connecter avec `nora@nexus.test`.
3. Créer une organisation avec l'adresse e-mail du futur SG.
4. Sans SMTP, le lien d'activation s'affiche **dans la console de l'API**. L'ouvrir dans une fenêtre privée : sinon, l'activation remplace la session du Super Admin.

## 3. Routes exposées

Toutes sous `/api` et réservées au Super Admin. Détail : [contrat-api.md](../nexus_backend/docs/contrat-api.md).

| Route | Rôle | Écran relié |
| --- | --- | --- |
| `GET /admin/organisations` | Liste | `/admin/organisations` |
| `POST /admin/organisations` | Créer l'espace et inviter le SG | `/admin/organisations/nouvelle` |
| `GET /admin/organisations/{id}` | Fiche | `/admin/organisations/{id}` |
| `POST /admin/organisations/{id}/invitation` | Renvoyer l'invitation | fiche |
| `POST /admin/organisations/{id}/disable` | Désactiver | fiche |
| `POST /admin/organisations/{id}/enable` | Réactiver | fiche |
| `DELETE /admin/organisations/{id}` | Supprimer | fiche |

## 4. Règles appliquées

- **Statut** : « En attente » tant que le SG n'a pas activé son compte, puis « Active ». « Désactivée » l'emporte sur les deux.
- **Code** : de 3 à 12 lettres ou chiffres, comme sur la maquette, mis en majuscules et unique.
- **E-mail du SG** : refusé s'il appartient déjà à un compte NEXUS.
- **Nouvelle invitation** : annule le lien précédent. Refusée si le SG a déjà activé son compte ou si l'organisation est désactivée.
- **Désactivation** : les membres sont déconnectés et ne peuvent plus se connecter. Rien n'est supprimé.
- **Suppression** : il faut recopier le code de l'organisation pour confirmer. L'espace et ses comptes disparaissent, mais les données restent en base.
- **Compteurs** : « Membres actifs » ne compte ni les invités ni les comptes désactivés. « Documents signés » compte les documents signés au moins une fois.
- **Journal** : création, renvoi, désactivation, réactivation et suppression sont tracés dans `audit_logs`, avec l'organisation visée.

## 5. Choix à connaître

1. **Supprimer une organisation supprime aussi ses comptes.** Sinon, leurs adresses resteraient bloquées et ne pourraient pas être réinvitées ailleurs.
2. **Pas de retour en arrière depuis l'application** après une suppression. Les données existent toujours en base, mais les restaurer demande une intervention technique. La désactivation est là pour les fermetures provisoires.
3. **Mauvaise adresse de SG** : il n'y a pas d'écran pour la corriger. Il faut supprimer l'organisation et la recréer ; le code est alors de nouveau libre.

## 6. Fichiers

### Backend (`nexus_backend`)

| Fichier | Contenu |
| --- | --- |
| `app/controllers/platform_controller.py` | Les sept routes |
| `app/models/platform.py` | Statut, compteurs, création, désactivation, suppression |
| `app/views/platform.py` | JSON reçu et renvoyé |
| `app/models/journal.py` | Le journal accepte une cible (organisation ou compte) |
| `app/core/errors.py` | Plusieurs champs en erreur dans une même réponse |
| `tests/test_platform.py` | Tests du lot |

### Frontend (`nexus_frontend/src`)

| Fichier | Contenu |
| --- | --- |
| `features/platform/` (`api`, `schemas`, `types`, pages) | Liste, création et fiche branchées sur l'API |
| `features/platform/components/OrganisationDialogs.tsx` | Confirmations de désactivation et de suppression |
| `shared/ui/LoadError.tsx` | Message et bouton « Réessayer », réutilisables |
| `shared/lib/schemas.ts` | Règles de formulaire communes, sorties de `features/auth` |

**Supprimé** : `features/platform/demo.ts`, les organisations de démonstration.

## 7. Vérifications dans le navigateur

Faites sur `nexus_test`, avec des serveurs lancés pour l'occasion puis arrêtés :

- création : champs vides, code invalide, code et e-mail déjà pris, puis réussite ;
- invitation renvoyée : l'ancien lien est refusé, le nouveau active le compte ;
- le SG n'a pas accès à `/admin` ;
- désactivation : le SG est déconnecté et refusé, puis revient après réactivation ;
- suppression : bloquée tant que le code n'est pas exact ;
- recherche, filtre, organisation introuvable, API injoignable puis « Réessayer » ;
- fiche sur téléphone.

**Corrigé pendant ces vérifications** : sur téléphone, la fiche débordait de l'écran avec une adresse e-mail longue.

## 8. Suite

Lot 3 : onboarding et configuration de l'organisation par son SG. Il faut :

- les **clés Cloudinary** dans `nexus_backend/.env` (`CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`) pour le logo et les modèles Word ;
- si possible, les **modèles Word** de la JCI avec la balise `{{corps}}`, et les questions de chaque type de document.

Sans les clés, la partie sans fichiers peut déjà avancer : identité, mandats, types de réunion et commissions.
