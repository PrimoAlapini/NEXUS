# Lot 4 : membres et affectations

Date : 26 décembre 2026. Branche : `feature/rezah`, non commitée (avec le lot 3).

## Résultat

Le SG gère les comptes de son organisation depuis **Membres** : recherche, invitation (avec ou sans rôle de SG), nouveau lien, désactivation, réactivation, suppression, rôle de SG. Il nomme dans **Affectations** l'officier de chaque commission et les Directeurs de projet du mandat actif. Les rôles changent aussitôt.

Critère de fin du lot vérifié dans le navigateur : nommée officière de « Finances », Maya ouvre le rapport mensuel avec **Finances seulement**. L'officier retiré, la page se referme.

Les données de démo de la fonctionnalité membres (`features/members/demo.ts`) sont supprimées.

## Backend

| Fichier | Rôle |
| --- | --- |
| `app/models/members.py` (réécrit) | Annuaire et rôles du mandat actif, invitations, nouveau lien, désactivation, suppression, rôle de SG (D3), affectations |
| `app/views/members.py` (nouveau) | `MemberView`, `AssignmentsView` et les formats d'entrée |
| `app/controllers/member_controller.py` (nouveau) | 11 routes (voir `docs/contrat-api.md`, « Membres et affectations ») |
| `app/controllers/organisation_controller.py` | La route des invitations passe dans le contrôleur des membres, sans changement d'adresse |
| `tests/test_members.py` (nouveau) | 16 tests |

### Règles appliquées

- **D3, toujours un SG actif** :
  - désactiver, supprimer ou retirer son rôle au dernier SG actif est refusé (409 `last_org_admin`) ;
  - un SG invité ou désactivé ne compte pas ;
  - la ligne de l'organisation est verrouillée pendant le contrôle, donc deux SG qui se retirent le rôle en même temps ne peuvent pas laisser l'organisation sans SG.
- **Soi-même** : un SG ne peut ni se désactiver ni se supprimer (409 `self_action`). Il peut se retirer le rôle de SG s'il en reste un autre.
- **Désactivation** : le compte est déconnecté partout. Ses affectations restent, et il les retrouve s'il est réactivé. Un compte invité ne se désactive pas (409 `member_invited`) : on supprime son invitation.
- **Suppression** (logique) :
  - le compte perd ses sessions, ses liens en attente et ses affectations ;
  - son adresse peut être réinvitée ;
  - ses documents restent ;
  - pour un compte invité, c'est l'« annulation de l'invitation ».
- **Nouveau lien** : seul le dernier lien envoyé fonctionne (409 `already_activated` si le compte est déjà activé).
- **Affectations** : seul un compte actif peut être nommé. Un officier peut tenir plusieurs commissions. Un compte affecté puis désactivé reste visible, marqué « (désactivé) ».
- **Annuaire** :
  - le SG voit tous les comptes, les autres membres seulement les comptes actifs ;
  - la recherche porte sur chaque mot, dans le prénom, le nom ou l'adresse ;
  - les caractères `%` et `_` sont traités comme du texte.
- **Isolation** : un compte, une commission ou un mandat d'une autre organisation répond 404.
- **Journal** : chaque action est inscrite dans `audit_logs` (liste dans le contrat d'API).

## Frontend

- `features/members/api.ts` et `types.ts` : requêtes et mutations. Après chaque changement, l'annuaire, les affectations et le compte connecté sont rafraîchis, puisque les rôles du SG lui-même peuvent changer.
- `MembersPage` :
  - recherche différée ;
  - boutons selon le statut : renvoyer l'invitation, désactiver ou réactiver, modifier les rôles, supprimer ou annuler l'invitation ;
  - un message confirme chaque action, et les refus de l'API s'affichent tels quels.
- `MemberDialogs` : rôle de SG, invitation (avec l'erreur sous l'adresse), confirmation de suppression.
- `AssignmentsPage` : mandat actif de la session ; enregistrement immédiat à chaque choix d'officier ; ajout et retrait des Directeurs de projet. Sans mandat actif, un lien mène à la configuration.
- `QueryState` est déplacé de la configuration vers `shared/ui`, pour servir aux deux fonctionnalités.

## Vérifications

| Vérification | Résultat |
| --- | --- |
| `pytest` (base `nexus_test`) | **120 réussis** (104 après le lot 3) |
| `tsc -b`, `eslint .`, `prettier --check`, `npm run build` | OK |
| Parcours navigateur (Edge, Playwright, base de test remise à zéro) : recherche, invitation refusée puis envoyée, nouveau lien, annulation, réactivation, désactivation qui déconnecte, rôle de SG donné puis retiré, dernier SG protégé, officier et Directeur de projet nommés puis retirés, rapport mensuel ouvert puis refermé, droits d'un simple membre | **34/34**, aucune erreur serveur ni JavaScript |
| Largeur téléphone (375 px) : Membres et Affectations | aucun débordement |

Le script s'est d'abord arrêté sur des défauts du script lui-même (messages repérés comme des lignes de la liste, page lue avant la fin du rechargement), pas de l'application. Il a été corrigé, puis relancé en entier.

## Ce qui n'a pas été vérifié ou reste à faire

- L'envoi réel des e-mails (invitation, nouveau lien) n'est pas testé : les liens ont été lus dans la console de l'API.
- Les affectations ne se font que pour le **mandat actif** depuis l'écran. L'API accepte n'importe quel mandat de l'organisation, mais aucun écran ne permet encore de préparer le mandat suivant.
- Le rapport mensuel de démarrage est encore une maquette : le bouton « Commencer le questionnaire » ne crée pas de document (lot 5).
- Le frontend relit le compte connecté après chaque changement fait par le SG lui-même. Un autre membre dont les rôles changent ne voit la différence qu'au prochain chargement de page ou au prochain rafraîchissement de la session ; l'API, elle, applique les nouveaux droits dès la requête suivante.
