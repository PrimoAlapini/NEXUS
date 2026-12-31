import type { DocumentStatus, DocumentType } from '@/shared/domain';

/** Ligne de « Mes documents » (GET /documents). */
export interface DocumentSummary {
  id: number;
  title: string;
  type: DocumentType;
  version: number;
  status: DocumentStatus;
  /** Date ISO de la dernière modification. */
  updatedAt: string;
  /** Attribuée à la première signature. */
  reference?: string | null;
}

/** Tableau recopié des réponses, après le texte de sa rubrique (aperçu et Word). */
export interface SectionTable {
  columns: string[];
  /** Colonnes de nombres, alignées à droite. */
  numeric: boolean[];
  rows: string[][];
}

/** « list » : une puce par ligne. */
export type SectionStyle = 'normal' | 'list';

/** Rubrique du texte affichée sur la feuille d'aperçu. */
export interface DocumentSection {
  title: string;
  text: string;
  style?: SectionStyle;
  tables?: SectionTable[];
}

/** Types de réponse d'un modèle général (fichier YAML du Super Admin). */
export type AnswerType = 'text_short' | 'text_long' | 'number' | 'date' | 'time' | 'table';

export interface TableColumn {
  code: string;
  label: string;
  type: 'text' | 'number' | 'date';
}

/** Une ligne de tableau : { code_colonne: texte }. */
export type TableRow = Record<string, string>;

export type AnswerValue = string | TableRow[] | null;

/** Une question du modèle général et la réponse de l'auteur. */
export interface QuestionAnswer {
  code: string;
  text: string;
  help: string;
  /** Titre de la première rubrique alimentée : sert à regrouper les questions. */
  section: string;
  answerType: AnswerType;
  required: boolean;
  /** Longueur minimale d'un texte (0 : aucune). */
  minChars: number;
  /** Tableau : ses colonnes. */
  columns: TableColumn[];
  /** Reprise du document de projet (rapport de projet). */
  prefilled: boolean;
  value: AnswerValue;
}

export interface DraftSection {
  position: number;
  /** Code de la rubrique dans le modèle. */
  code: string | null;
  /** Verrouillé : il replace la rubrique dans le gabarit Word. */
  title: string;
  body: string;
  /** Corrigée par l'auteur : une nouvelle rédaction ne la réécrit pas. */
  edited: boolean;
  style: SectionStyle;
  /** Recopiés des réponses : ils se modifient dans le questionnaire. */
  tables: SectionTable[];
}

/** Reçu d'une version signée : copies figées au moment de la signature. */
export interface SignatureInfo {
  signerName: string;
  /** Fonction pour ce document (ex. Directeur de projet, Officier · commission). */
  signerRole: string;
  /** Date ISO de la signature. */
  signedAt: string;
  reference: string;
  verificationCode: string;
  /** Empreinte SHA-256 du Word signé. */
  sha256: string;
  /** « Message au secrétariat ». */
  message: string | null;
}

/** Décision du SG sur une version signée. */
export interface ReviewInfo {
  decision: 'archived' | 'correction_requested';
  /** Motif d'une correction demandée. */
  reason: string | null;
  decidedAt: string;
}

export interface DocumentVersionEntry {
  version: number;
  status: DocumentStatus;
  templateVersion: number;
  modelVersion: number;
  createdAt: string;
  draftValidatedAt: string | null;
  /** Version signée : son Word se télécharge. */
  signedAt: string | null;
  verificationCode: string | null;
  review: ReviewInfo | null;
}

/** Un document et sa version en cours (GET /documents/{id}). */
export interface DocumentDetail extends DocumentSummary {
  createdAt: string;
  mandate: { id: number; name: string };
  commission: { id: number; name: string } | null;
  project: { id: number; title: string } | null;
  plannedDate: string | null;
  /** « 2026-11 » (rapport mensuel). */
  periodMonth: string | null;
  periodLabel: string | null;
  /** Gabarit Word de l'organisation et modèle général, figés pour cette version. */
  template: { id: number; documentType: DocumentType; version: number; title: string };
  model: { id: number; documentType: DocumentType; version: number; title: string };
  questions: QuestionAnswer[];
  /** Vide tant que le brouillon n'a pas été rédigé. */
  sections: DraftSection[];
  draftValidatedAt: string | null;
  /** Version en cours signée : son reçu, puis la décision du SG. */
  signature: SignatureInfo | null;
  review: ReviewInfo | null;
  versions: DocumentVersionEntry[];
  canDelete: boolean;
  /** Version renvoyée en correction ou archivée : l'auteur peut créer la suivante. */
  canCreateVersion: boolean;
}

/** Gabarit actif d'un type (GET /documents/templates). */
export interface ActiveTemplate {
  documentType: DocumentType;
  version: number;
  title: string;
  /** Version du modèle général publié ; null : le type n'est pas encore utilisable. */
  modelVersion: number | null;
}

/** Contexte envoyé à la création (POST /documents). */
export interface NewDocumentInput {
  type: Exclude<DocumentType, 'PRO'>;
  title?: string;
  commissionId?: number | null;
  plannedDate?: string | null;
  periodMonth?: string;
  projectId?: number;
  periodLabel?: string | null;
}

/** Repère les mentions « [à compléter : …] » laissées dans le texte. */
export const TO_COMPLETE_PATTERN = /(\[à compléter[^\]]*\])/g;

export function countToComplete(texts: readonly string[]): number {
  return texts.reduce((total, text) => total + (text.match(TO_COMPLETE_PATTERN)?.length ?? 0), 0);
}

/** Les rubriques du brouillon, telles que la feuille d'aperçu les affiche. */
export const toPaper = (
  sections: readonly Pick<DraftSection, 'title' | 'body' | 'style' | 'tables'>[],
): DocumentSection[] =>
  sections.map((section) => ({
    title: section.title,
    text: section.body,
    style: section.style,
    tables: section.tables,
  }));
