import type { DocumentType } from '@/shared/domain';

/* Ce que renvoie l'API (nexus_backend/docs/contrat-api.md, lot 3). Dates ISO. */

export interface OrganisationSettings {
  id: number;
  name: string;
  /** Fixé par le Super Admin, repris dans les références : non modifiable ici. */
  code: string;
  currency: string;
  commissionLabel: string;
  commissionHeadLabel: string;
  validatorLabel: string;
  /** À préfixer par l'URL de l'API. null sans logo. */
  logoUrl: string | null;
  onboardingCompleted: boolean;
}

export interface Mandate {
  id: number;
  name: string;
  /** Code repris dans les références des documents. */
  code: string;
  startDate: string;
  endDate: string;
  isActive: boolean;
  commissionCount: number;
}

export interface SavedCommission {
  id: number;
  name: string;
}

export const ANSWER_TYPES = ['short', 'long', 'number', 'date'] as const;
export type AnswerType = (typeof ANSWER_TYPES)[number];

export interface TemplateQuestion {
  section: string;
  key: string;
  label: string;
  answerType: AnswerType;
  required: boolean;
}

export interface Template {
  id: number;
  documentType: DocumentType;
  version: number;
  title: string;
  fileName: string | null;
  createdAt: string;
  questions: TemplateQuestion[];
}

/** Un type de document et son modèle actif. */
export interface TemplateSlot {
  documentType: DocumentType;
  active: Template | null;
}

export type OnboardingStep = 'identite' | 'commissions' | 'modeles';

export interface OnboardingState {
  completed: boolean;
  /** Étape où reprendre. */
  step: OnboardingStep;
  hasActiveMandate: boolean;
  commissions: number;
  templates: number;
  members: number;
}

/** Balises que le fichier Word peut contenir (maquette 37). */
export const TEMPLATE_TAGS = {
  required: '{{corps}}',
  optional: [
    '{{signature}}',
    '{{titre}}',
    '{{organisation}}',
    '{{mandat}}',
    '{{date}}',
    '{{auteur}}',
  ],
};
