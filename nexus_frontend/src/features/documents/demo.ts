import type { DocumentSection, DocumentSummary } from './types';

/*
 * DONNÉES DE DÉMO (temporaires) des écrans du lot 6 : signature, examen par le SG, archives.
 * Les documents de l'auteur (liste, questionnaire, brouillon) viennent de l'API depuis le lot 5.
 */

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

/** Texte d'un document de démonstration (signature, examen, archives). */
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

/** Types de réunion proposés dans la procuration (lot 7). */
export const DEMO_MEETINGS = [
  'Assemblée des membres',
  "Conseil d'administration",
  'Réunion de bureau',
];
