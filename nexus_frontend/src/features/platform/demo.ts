/* DONNÉES DE DÉMO (temporaires) de l'espace Super Admin. Remplacées par l'API plus tard. */

/**
 * Statut vu par le Super Admin :
 * - pending  : créée, le SG n'a pas encore activé son compte ;
 * - active   : le SG a activé son compte ;
 * - disabled : plus personne ne peut s'y connecter.
 */
export type PlatformOrganisationStatus = 'active' | 'pending' | 'disabled';

export const PLATFORM_STATUSES: PlatformOrganisationStatus[] = ['active', 'pending', 'disabled'];

export interface PlatformOrganisation {
  id: number;
  name: string;
  code: string;
  status: PlatformOrganisationStatus;
  /** Le SG : son nom n'est connu qu'après l'activation. */
  sg: { name: string | null; email: string };
  members: number;
  signedDocuments: number;
  /** Dates ISO. */
  createdAt: string;
  invitedAt: string;
}

export const DEMO_PLATFORM_ORGANISATIONS: PlatformOrganisation[] = [
  {
    id: 1,
    name: 'Atelier Sillage',
    code: 'SILLAGE',
    status: 'active',
    sg: { name: 'Camille Renaud', email: 'camille@sillage.test' },
    members: 24,
    signedDocuments: 38,
    createdAt: '2026-01-12',
    invitedAt: '2026-01-12',
  },
  {
    id: 2,
    name: 'Collectif Boréal',
    code: 'BOREAL',
    status: 'active',
    sg: { name: 'Hugo Lefèvre', email: 'hugo@boreal.test' },
    members: 11,
    signedDocuments: 9,
    createdAt: '2026-03-04',
    invitedAt: '2026-03-04',
  },
  {
    id: 3,
    name: 'Maison des Associations',
    code: 'MDA',
    status: 'pending',
    sg: { name: null, email: 'secretariat@mda.test' },
    members: 0,
    signedDocuments: 0,
    createdAt: '2026-11-20',
    invitedAt: '2026-11-20',
  },
  {
    id: 4,
    name: 'Réseau Solidaire Nord',
    code: 'RSN',
    status: 'active',
    sg: { name: 'Inès Diallo', email: 'ines@rsn.test' },
    members: 42,
    signedDocuments: 117,
    createdAt: '2025-09-30',
    invitedAt: '2025-09-30',
  },
  {
    id: 5,
    name: 'Club Horizon',
    code: 'HORIZON',
    status: 'disabled',
    sg: { name: 'Paul Girard', email: 'paul@horizon.test' },
    members: 7,
    signedDocuments: 4,
    createdAt: '2025-06-15',
    invitedAt: '2025-06-15',
  },
];

export function findDemoOrganisation(id: string | undefined): PlatformOrganisation | undefined {
  return DEMO_PLATFORM_ORGANISATIONS.find((organisation) => String(organisation.id) === id);
}
