import { DEMO_COMMISSIONS, DEMO_PREVIOUS_COMMISSIONS } from '@/shared/demo';
import type { Commission, DocumentType } from '@/shared/domain';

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

export interface Mandate {
  name: string;
  /** Dates ISO. */
  start: string;
  end: string;
}

/** Mandats de l'organisation (maquette 35), du plus récent au plus ancien. */
export const DEMO_ACTIVE_MANDATE: Mandate = {
  name: '2026',
  start: '2026-01-01',
  end: '2026-12-31',
};

export const DEMO_MANDATES: Mandate[] = [
  // Préparé à l'avance, encore sans commissions : le SG peut recopier celles de 2026.
  { name: '2027', start: '2027-01-01', end: '2027-12-31' },
  DEMO_ACTIVE_MANDATE,
  { name: '2025', start: '2025-01-01', end: '2025-12-31' },
];

/** Commissions de chaque mandat, par nom de mandat. Absent : aucune commission. */
export const DEMO_COMMISSIONS_BY_MANDATE: Record<string, readonly Commission[]> = {
  '2026': DEMO_COMMISSIONS,
  '2025': DEMO_PREVIOUS_COMMISSIONS,
};

/** Mandat qui précède celui-ci dans le temps (source de la recopie des commissions). */
export function previousMandate(mandate: Mandate): Mandate | undefined {
  return DEMO_MANDATES.filter((other) => other.start < mandate.start).sort((a, b) =>
    b.start.localeCompare(a.start),
  )[0];
}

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
