import type { AccountStatus, Role } from '@/shared/domain';

/** Un compte de l'organisation (GET /members). Nom null tant que le compte n'est pas activé. */
export interface Member {
  id: number;
  firstName: string | null;
  lastName: string | null;
  email: string;
  status: AccountStatus;
  /** Rôles dans le mandat actif. */
  roles: Role[];
  /** Comptes invités : dernier lien envoyé et son expiration. */
  invitedAt: string | null;
  invitationExpiresAt: string | null;
}

export type AssignableMember = Pick<Member, 'id' | 'firstName' | 'lastName' | 'email' | 'status'>;

/** Affectations d'un mandat (GET /mandates/{id}/assignments). */
export interface Assignments {
  mandateId: number;
  mandateName: string;
  isActive: boolean;
  commissions: { id: number; name: string; officerId: number | null }[];
  projectLeadIds: number[];
  /** Comptes actifs, plus les comptes affectés qui ne le sont plus (désactivés). */
  members: AssignableMember[];
}

/** « Camille Renaud », ou l'adresse tant que le compte n'est pas activé. */
export function memberName(member: Pick<Member, 'firstName' | 'lastName' | 'email'>): string {
  const name = [member.firstName, member.lastName].filter(Boolean).join(' ');
  return name || member.email;
}
