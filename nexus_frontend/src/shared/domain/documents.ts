import type { OrgRole, Role } from './roles';

/**
 * Les 4 types de documents (maquette 06).
 * `requiredRole` : rôle nécessaire pour en créer un. La procuration est ouverte à tout membre.
 */
export const DOCUMENT_TYPES = {
  DPJ: { requiredRole: 'project_lead' },
  RMC: { requiredRole: 'unit_head' },
  RPJ: { requiredRole: 'project_lead' },
  PRO: { requiredRole: 'member' },
} as const satisfies Record<string, { requiredRole: OrgRole }>;

export type DocumentType = keyof typeof DOCUMENT_TYPES;

export const DOCUMENT_TYPE_CODES = Object.keys(DOCUMENT_TYPES) as DocumentType[];

/** États d'un document (doc 03, cycle de vie). */
export const DOCUMENT_STATUSES = ['draft', 'ready', 'submitted', 'toCorrect', 'archived'] as const;

export type DocumentStatus = (typeof DOCUMENT_STATUSES)[number];

/** Le compte peut-il créer ce type de document ? (règle d'affichage ; le serveur décidera.) */
export function canCreateDocument(roles: readonly Role[], type: DocumentType): boolean {
  return roles.includes(DOCUMENT_TYPES[type].requiredRole);
}
