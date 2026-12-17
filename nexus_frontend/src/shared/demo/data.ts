import type { Commission, Mandate, Organisation, Role, User } from '@/shared/domain';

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
  onboardingCompleted: true,
};

const DEMO_MANDATE: Mandate = { id: 1, name: '2026' };

export const DEMO_MANDATE_YEAR = 2026;

/**
 * Commissions du mandat actif, créées par le SG (Configuration › Commissions).
 * Ce sont celles du seed backend ; une autre organisation, ou un autre mandat, aura les siennes.
 */
export const DEMO_COMMISSIONS = [
  { id: 1, name: 'Affaires et Entrepreneuriat' },
  { id: 2, name: 'Communication et Marketing' },
  { id: 3, name: 'Croissance et Développement' },
  { id: 4, name: 'Finances' },
  { id: 5, name: 'Formation' },
  { id: 6, name: 'Management' },
  { id: 7, name: 'Projets et Thème Principal' },
  { id: 8, name: 'Relations Extérieures' },
  { id: 9, name: 'Secrétariat' },
] as const satisfies readonly Commission[];

/** Commissions du mandat précédent : moins nombreuses, pour montrer qu'elles varient. */
export const DEMO_PREVIOUS_COMMISSIONS: readonly Commission[] = [
  { id: 101, name: 'Affaires et Entrepreneuriat' },
  { id: 102, name: 'Communication' },
  { id: 103, name: 'Finances' },
  { id: 104, name: 'Formation' },
  { id: 105, name: 'Projets' },
  { id: 106, name: 'Secrétariat' },
];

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
    mandate: null,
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
    mandate: DEMO_MANDATE,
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
    mandate: DEMO_MANDATE,
    commissions: [DEMO_COMMISSIONS[1], DEMO_COMMISSIONS[7]],
  },
  project_lead: {
    id: 4,
    firstName: 'Lina',
    lastName: 'Moreau',
    email: 'lina@sillage.test',
    roles: ['member', 'project_lead'],
    status: 'active',
    organisation: DEMO_ORGANISATION,
    mandate: DEMO_MANDATE,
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
    mandate: DEMO_MANDATE,
    commissions: [],
  },
};
