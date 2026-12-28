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

/** Partie du texte affichée sur la feuille d'aperçu. */
export interface DocumentSection {
  title: string;
  text: string;
}

export type AnswerType = 'short' | 'long' | 'number' | 'date';

export interface QuestionAnswer {
  key: string;
  section: string;
  label: string;
  answerType: AnswerType;
  required: boolean;
  value: string | null;
}

export interface DraftSection {
  position: number;
  /** Verrouillé : il replace la partie dans le modèle Word. */
  title: string;
  body: string;
  /** Corrigée par l'auteur : une nouvelle rédaction ne la réécrit pas. */
  edited: boolean;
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
  template: { id: number; documentType: DocumentType; version: number; title: string };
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

/** Modèle actif d'un type (GET /documents/templates). */
export interface ActiveTemplate {
  documentType: DocumentType;
  version: number;
  title: string;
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

/** Les parties du brouillon, telles que la feuille d'aperçu les affiche. */
export const toPaper = (sections: readonly DraftSection[]): DocumentSection[] =>
  sections.map((section) => ({ title: section.title, text: section.body }));
