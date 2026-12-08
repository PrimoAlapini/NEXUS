import type { DocumentType } from '@/shared/domain';

/* DONNÉES DE DÉMO (temporaires) de la configuration. Remplacées par l'API plus tard. */

/** Identité et vocabulaire de l'organisation (maquette 34). */
export const DEMO_IDENTITY = {
  name: 'Atelier Sillage',
  code: 'SILLAGE',
  currency: 'EUR',
  commissionLabel: 'Commission',
  commissionHeadLabel: 'Responsable',
  validatorLabel: 'Secrétariat général',
};

/** Mandats de l'organisation (maquette 35), du plus récent au plus ancien. */
export const DEMO_ACTIVE_MANDATE = { name: '2026', start: '2026-01-01', end: '2026-12-31' };

export const DEMO_MANDATES = [
  DEMO_ACTIVE_MANDATE,
  { name: '2025', start: '2025-01-01', end: '2025-12-31' },
];

export const DEMO_MEETING_TYPES = ['Assemblée des membres', 'Conseil de coordination'];

/** Modèles Word actifs, un par type de document (maquette 36). */
export interface Template {
  type: DocumentType;
  title: string;
  file: string;
  version: number;
}

export const DEMO_TEMPLATES: Template[] = [
  { type: 'DPJ', title: 'Fiche projet', file: 'sillage-dpj.docx', version: 1 },
  { type: 'RMC', title: 'Rapport mensuel', file: 'sillage-rmc.docx', version: 2 },
  { type: 'RPJ', title: 'Bilan de projet', file: 'sillage-rpj.docx', version: 1 },
  { type: 'PRO', title: 'Procuration', file: 'sillage-pro.docx', version: 1 },
];

/** Questions d'un modèle et rubrique du texte qu'elles alimentent (maquette 37). */
export interface TemplateQuestion {
  section: string;
  key: string;
  label: string;
  answer: 'short' | 'long' | 'number' | 'date';
  required: boolean;
}

export const ANSWER_TYPES = ['short', 'long', 'number', 'date'] as const;

export const DEMO_TEMPLATE_QUESTIONS: TemplateQuestion[] = [
  {
    section: 'Activités réalisées',
    key: 'actions',
    label: 'Quelles activités ont été réalisées ?',
    answer: 'long',
    required: true,
  },
  {
    section: 'Suites à donner',
    key: 'suite',
    label: 'Quelles sont les prochaines étapes ?',
    answer: 'long',
    required: true,
  },
];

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
