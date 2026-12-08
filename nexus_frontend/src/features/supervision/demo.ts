import { DEMO_SECTIONS, type DocumentSection, type DocumentSummary } from '@/features/documents';

/* DONNÉES DE DÉMO (temporaires) de la supervision et des archives. Remplacées par l'API plus tard. */

/** Document signé par un membre, en attente du SG (maquettes 18 et 19). */
export interface Submission extends DocumentSummary {
  author: string;
  /** Message laissé au secrétariat au moment de la signature. */
  message?: string;
}

/** File « À valider » : les plus anciennes soumissions en premier. */
export const DEMO_SUBMISSIONS: Submission[] = [
  {
    id: 15,
    title: 'Jardins ouverts du quartier',
    type: 'DPJ',
    version: 2,
    status: 'submitted',
    updatedAt: '2026-11-18',
    author: 'Lina Moreau',
    message: 'Voici la deuxième version, avec le budget complété.',
  },
  {
    id: 21,
    title: 'Communication et Marketing · novembre',
    type: 'RMC',
    version: 1,
    status: 'submitted',
    updatedAt: '2026-11-21',
    author: 'Karim Benali',
  },
  {
    id: 22,
    title: 'Bilan · Atelier couture solidaire',
    type: 'RPJ',
    version: 1,
    status: 'submitted',
    updatedAt: '2026-11-25',
    author: 'Inès Garnier',
    message: 'Les photos de la séance sont jointes au dossier papier.',
  },
];

export function findDemoSubmission(id: string | undefined): Submission | undefined {
  return DEMO_SUBMISSIONS.find((submission) => String(submission.id) === id);
}

/** Versions validées de toute l'organisation (maquettes 23 et 25), visibles par chaque membre. */
export const DEMO_ARCHIVES: DocumentSummary[] = [
  {
    id: 15,
    title: 'Jardins ouverts du quartier',
    type: 'DPJ',
    version: 2,
    status: 'archived',
    updatedAt: '2026-11-26',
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
    id: 9,
    title: 'Communication et Marketing · septembre',
    type: 'RMC',
    version: 1,
    status: 'archived',
    updatedAt: '2026-10-12',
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

/** Une soumission tout juste validée (maquette 22) s'ouvre aussi comme une archive. */
export function findDemoArchive(id: string | undefined): DocumentSummary | undefined {
  const archive = DEMO_ARCHIVES.find((document) => String(document.id) === id);
  if (archive) return archive;
  const submission = findDemoSubmission(id);
  return submission && { ...submission, status: 'archived' };
}

/** Texte d'une version corrigée : plus aucune mention « à compléter » (maquettes 19 et 24). */
export const DEMO_FINAL_SECTIONS: DocumentSection[] = DEMO_SECTIONS.map((section) =>
  section.title === 'III. Budget'
    ? {
        ...section,
        text: "Budget prévisionnel : 280 € (plants, terreau et entretien de l'outillage partagé).",
      }
    : section,
);
