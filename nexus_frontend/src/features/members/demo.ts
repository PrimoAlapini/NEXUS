import { DEMO_USERS } from '@/shared/demo';
import type { User } from '@/shared/domain';

/* DONNÉES DE DÉMO (temporaires) des membres et du mandat. Remplacées par l'API plus tard. */

export type Member = Pick<User, 'id' | 'firstName' | 'lastName' | 'email' | 'roles' | 'status'>;

/** Annuaire de l'organisation (maquette 29) : les profils de démo, plus une invitation en cours. */
export const DEMO_MEMBERS: Member[] = [
  DEMO_USERS.org_admin,
  DEMO_USERS.unit_head,
  DEMO_USERS.project_lead,
  DEMO_USERS.member,
  {
    id: 6,
    firstName: 'Louise',
    lastName: 'Petit',
    email: 'louise@sillage.test',
    roles: ['member'],
    status: 'invited',
  },
  {
    id: 7,
    firstName: 'Hugo',
    lastName: 'Lambert',
    email: 'hugo@sillage.test',
    roles: ['member'],
    status: 'disabled',
  },
];

/**
 * Officier de chaque commission pour le mandat (maquette 33), par id de commission.
 * Absent : non attribuée. Un officier peut tenir plusieurs commissions.
 */
export const DEMO_COMMISSION_OFFICERS: Record<number, number> = Object.fromEntries(
  DEMO_USERS.unit_head.commissions.map((commission) => [commission.id, DEMO_USERS.unit_head.id]),
);

/** Directeurs de projet du mandat (maquette 33). */
export const DEMO_PROJECT_LEAD_IDS = [DEMO_USERS.org_admin.id, DEMO_USERS.project_lead.id];
