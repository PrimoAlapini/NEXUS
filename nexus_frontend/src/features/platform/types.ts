import type { AccountStatus, DocumentType } from '@/shared/domain';

/**
 * Statut vu par le Super Admin :
 * - pending  : créée, le SG n'a pas encore activé son compte ;
 * - active   : le SG a activé son compte ;
 * - disabled : plus personne ne peut s'y connecter.
 */
export type PlatformOrganisationStatus = 'active' | 'pending' | 'disabled';

export const PLATFORM_STATUSES: PlatformOrganisationStatus[] = ['active', 'pending', 'disabled'];

/** Une organisation, telle que renvoyée par `/api/admin/organisations`. Dates ISO. */
export interface PlatformOrganisation {
  id: number;
  name: string;
  code: string;
  status: PlatformOrganisationStatus;
  onboardingCompleted: boolean;
  sg: {
    /** Connu seulement après l'activation. */
    name: string | null;
    email: string;
    status: AccountStatus;
    invitedAt: string | null;
    invitationExpiresAt: string | null;
  } | null;
  /** Comptes actifs. */
  members: number;
  signedDocuments: number;
  createdAt: string;
}

/** Une version d'un modèle général (YAML), telle que renvoyée par `/api/admin/models`. */
export interface GeneralModel {
  id: number;
  documentType: DocumentType;
  version: number;
  title: string;
  fileName: string;
  /** `model_version` écrit dans le fichier YAML. */
  modelVersion: number | null;
  isActive: boolean;
  /** Utilisée par au moins un document : elle ne peut plus être supprimée. */
  inUse: boolean;
  sections: number;
  questions: number;
  createdAt: string;
}
