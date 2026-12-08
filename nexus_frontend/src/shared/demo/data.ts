import { COMMISSIONS, type Organisation, type Role, type User } from '@/shared/domain';

/*
 * DONNÉES DE DÉMO (temporaires)
 * ─────────────────────────────
 * Contenu écrit en dur pour construire les pages sans backend.
 * À supprimer quand l'API sera branchée : les pages liront alors les vraies données.
 */

export const DEMO_ORGANISATION: Organisation = {
  id: 1,
  name: 'Atelier Sillage',
  code: 'SILLAGE',
  status: 'active',
};

export const DEMO_MANDATE_YEAR = 2026;

/** Un utilisateur de démo par profil (le profil = son rôle principal). */
export const DEMO_USERS: Record<Role, User> = {
  super_admin: {
    id: 1,
    firstName: 'Nora',
    lastName: 'Bensaïd',
    email: 'nora@nexus.test',
    roles: ['super_admin'],
    status: 'active',
    organisation: null,
    commissions: [],
  },
  org_admin: {
    id: 2,
    firstName: 'Camille',
    lastName: 'Renaud',
    email: 'camille@sillage.test',
    roles: ['member', 'org_admin', 'project_lead'],
    status: 'active',
    organisation: DEMO_ORGANISATION,
    commissions: [],
  },
  unit_head: {
    id: 3,
    firstName: 'Yanis',
    lastName: 'Martin',
    email: 'yanis@sillage.test',
    roles: ['member', 'unit_head'],
    status: 'active',
    organisation: DEMO_ORGANISATION,
    commissions: [COMMISSIONS[1], COMMISSIONS[7]],
  },
  project_lead: {
    id: 4,
    firstName: 'Lina',
    lastName: 'Moreau',
    email: 'lina@sillage.test',
    roles: ['member', 'project_lead'],
    status: 'active',
    organisation: DEMO_ORGANISATION,
    commissions: [],
  },
  member: {
    id: 5,
    firstName: 'Maya',
    lastName: 'Faure',
    email: 'maya@sillage.test',
    roles: ['member'],
    status: 'active',
    organisation: DEMO_ORGANISATION,
    commissions: [],
  },
};

export function fullName(user: Pick<User, 'firstName' | 'lastName'>): string {
  return `${user.firstName} ${user.lastName}`;
}
