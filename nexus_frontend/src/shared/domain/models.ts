import type { Role } from './roles';

/** Une organisation (un espace documentaire), créée par le Super Admin. */
export interface Organisation {
  id: number;
  name: string;
  /** Code court affiché dans l'interface, ex. « SILLAGE ». */
  code: string;
  status: 'active' | 'disabled';
  /** Le SG a terminé la configuration de départ (onboarding). */
  onboardingCompleted: boolean;
}

/** Un mandat d'une organisation, ex. « 2026 » ou « 2025-2026 ». */
export interface Mandate {
  id: number;
  name: string;
}

/**
 * Une commission d'un mandat. Chaque SG crée les siennes : leur nombre et leurs noms
 * changent d'une organisation à l'autre et d'un mandat à l'autre.
 */
export interface Commission {
  id: number;
  name: string;
}

export type AccountStatus = 'invited' | 'active' | 'disabled';

/** L'utilisateur connecté, tel que renvoyé par l'API. */
export interface User {
  id: number;
  firstName: string;
  lastName: string;
  email: string;
  /** Rôles cumulés. Toujours `member` pour un compte d'organisation. */
  roles: Role[];
  status: AccountStatus;
  /** null pour le Super Admin (hors organisation). */
  organisation: Organisation | null;
  /** Mandat actif, choisi par le SG. null : aucun, ou Super Admin. */
  mandate: Mandate | null;
  /** Commissions attribuées à l'officier pour le mandat courant (une ou plusieurs). Vide sinon. */
  commissions: Commission[];
}
