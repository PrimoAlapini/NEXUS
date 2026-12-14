import type { DocumentStatus, DocumentType } from '@/shared/domain';

/* DONNÉES DE DÉMO (temporaires) des documents. Remplacées par l'API plus tard. */

export interface DocumentSummary {
  id: number;
  title: string;
  type: DocumentType;
  version: number;
  status: DocumentStatus;
  /** Date ISO de la dernière modification. */
  updatedAt: string;
}

/** Documents de l'utilisateur, du plus récent au plus ancien. La procuration n'en crée pas. */
export const DEMO_DOCUMENTS: DocumentSummary[] = [
  {
    id: 15,
    title: 'Jardins ouverts du quartier',
    type: 'DPJ',
    version: 1,
    status: 'ready',
    updatedAt: '2026-11-24',
  },
  {
    id: 14,
    title: 'Atelier de réparation partagé',
    type: 'DPJ',
    version: 1,
    status: 'draft',
    updatedAt: '2026-11-18',
  },
  {
    id: 13,
    title: 'Communication et Marketing · octobre',
    type: 'RMC',
    version: 2,
    status: 'toCorrect',
    updatedAt: '2026-11-17',
  },
  {
    id: 12,
    title: 'Bibliothèque de quartier',
    type: 'DPJ',
    version: 1,
    status: 'archived',
    updatedAt: '2026-11-16',
  },
  {
    id: 11,
    title: 'Communication et Marketing · septembre',
    type: 'RMC',
    version: 1,
    status: 'submitted',
    updatedAt: '2026-10-08',
  },
  {
    id: 10,
    title: 'Bilan · Fête des voisins',
    type: 'RPJ',
    version: 1,
    status: 'archived',
    updatedAt: '2026-09-21',
  },
];

export function findDemoDocument(id: string | undefined): DocumentSummary | undefined {
  return DEMO_DOCUMENTS.find((document) => String(document.id) === id);
}

/** Document ouvert après « Commencer le questionnaire ». */
export const DEMO_NEW_DOCUMENT_ID = 15;

/** Questionnaire du modèle (maquette 11). `section` : partie du texte qui reprend la réponse. */
export interface Question {
  id: number;
  label: string;
  section: string;
  answer: string;
  multiline?: boolean;
  optional?: boolean;
}

export const DEMO_QUESTIONS: Question[] = [
  {
    id: 1,
    label: "Quelle est l'idée du projet ?",
    section: 'Présentation',
    answer:
      'Ouvrir un petit jardin partagé près de la bibliothèque pour échanger plants, savoir-faire et outils.',
    multiline: true,
  },
  {
    id: 2,
    label: "À qui s'adresse le projet ?",
    section: 'Présentation',
    answer: 'Habitantes et habitants du quartier, familles et bénévoles.',
  },
  {
    id: 3,
    label: 'Quelles sont les principales actions ?',
    section: 'Mise en œuvre',
    answer:
      'Organiser une première matinée de plantation. Mettre en place un calendrier des permanences.',
    multiline: true,
  },
  {
    id: 4,
    label: 'Quel est le budget prévisionnel ?',
    section: 'Budget · EUR',
    answer: '',
  },
  {
    id: 5,
    label: 'Comment mesurerez-vous les résultats ?',
    section: 'Suivi',
    answer: 'Compter les participants et noter les plantations réalisées à chaque rencontre.',
    multiline: true,
    optional: true,
  },
];

/** Texte rédigé à partir des réponses (maquettes 12 et 14). Les titres sont verrouillés. */
export interface DocumentSection {
  title: string;
  text: string;
}

export const DEMO_SECTIONS: DocumentSection[] = [
  {
    title: 'I. Présentation',
    text: 'Ouvrir un petit jardin partagé près de la bibliothèque pour échanger plants, savoir-faire et outils.\nHabitantes et habitants du quartier, familles et bénévoles.',
  },
  {
    title: 'II. Mise en œuvre',
    text: 'Organiser une première matinée de plantation. Mettre en place un calendrier des permanences.',
  },
  { title: 'III. Budget', text: '[à compléter : Quel est le budget prévisionnel ?]' },
  {
    title: 'IV. Suivi',
    text: 'Compter les participants et noter les plantations réalisées à chaque rencontre.',
  },
];

/** Repère les mentions « [à compléter : …] » laissées dans le texte. */
export const TO_COMPLETE_PATTERN = /(\[à compléter[^\]]*\])/g;

export function countToComplete(sections: DocumentSection[]): number {
  return sections.reduce(
    (total, section) => total + (section.text.match(TO_COMPLETE_PATTERN)?.length ?? 0),
    0,
  );
}

/** Ce qui est figé à la signature : reçu (maquette 16) et bloc de signature du document. */
export interface SignatureInfo {
  /** Le compte connecté qui a signé. */
  signatory: string;
  /** Sa fonction pour ce document (ex. Directeur de projet, Officier · commission). */
  role: string;
  reference: string;
  code: string;
  /** Empreinte SHA-256 de la version signée. */
  fingerprint: string;
  /** Date ISO de la signature. */
  signedAt: string;
}

export const DEMO_RECEIPT: SignatureInfo = {
  signatory: 'Lina Moreau',
  role: 'Directrice de projet',
  reference: 'SILLAGE-DPJ-2026-2026-015',
  code: '23LC-TE2T',
  fingerprint: '835ebf4a861d8253e6f809846ef741559cb5d6520c977e3f75eebf21ba6eac40',
  signedAt: '2026-11-24',
};

/** Motif de la demande de correction du SG (maquette 21). */
export const DEMO_CORRECTION_MESSAGE =
  "Merci d'ajouter le montant prévu pour les plants et l'outillage partagé.";

/** Listes des formulaires de démarrage (maquettes 07 à 10). Les commissions : `DEMO_COMMISSIONS`. */
export const DEMO_MEETINGS = [
  'Assemblée des membres',
  "Conseil d'administration",
  'Réunion de bureau',
];
export const DEMO_PROJECTS = DEMO_DOCUMENTS.filter((document) => document.type === 'DPJ').map(
  (document) => document.title,
);
