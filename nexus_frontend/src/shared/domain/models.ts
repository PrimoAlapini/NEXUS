import type { Role } from './roles';

/** Une organisation (un espace documentaire), créée par le Super Admin. */
export interface Organisation {
  id: number;
  name: string;
  /** Code court affiché dans l'interface, ex. « SILLAGE ». */
  code: string;
  status: 'active' | 'disabled';
}

/** Une des 9 commissions fixes (voir `COMMISSIONS`). */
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
  /** Commissions attribuées à l'officier pour le mandat courant (une ou plusieurs). Vide sinon. */
  commissions: Commission[];
}
