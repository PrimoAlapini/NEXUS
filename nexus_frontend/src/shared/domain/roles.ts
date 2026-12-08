/**
 * Les 5 rôles de NEXUS (voir AGENT.md §2).
 * - super_admin : équipe NEXUS, hors organisation, crée les organisations.
 * - org_admin    : Secrétaire Général (SG), administre son organisation.
 * - unit_head    : Officier, rattaché à une ou plusieurs commissions pour un mandat.
 * - project_lead : Directeur de Projet (DP) pour un mandat.
 * - member       : tout compte actif d'une organisation.
 */
export const ROLES = ['super_admin', 'org_admin', 'unit_head', 'project_lead', 'member'] as const;

export type Role = (typeof ROLES)[number];

/** Rôles qui existent à l'intérieur d'une organisation (tous sauf super_admin). */
export type OrgRole = Exclude<Role, 'super_admin'>;

export function hasRole(roles: readonly Role[], role: Role): boolean {
  return roles.includes(role);
}

export function isSuperAdmin(roles: readonly Role[]): boolean {
  return hasRole(roles, 'super_admin');
}

export function isOrgAdmin(roles: readonly Role[]): boolean {
  return hasRole(roles, 'org_admin');
}
