import type { DocumentSummary, ReviewInfo, SignatureInfo } from '@/features/documents';
import type { DocumentStatus } from '@/shared/domain';

/** Une version signée dans la file « À valider » ou les archives (GET /submissions, /archives). */
export interface SignedSummary extends DocumentSummary {
  reference: string;
  author: { id: number; name: string };
  signedAt: string;
  /** Date de la décision ; null tant que la version attend le SG. */
  decidedAt: string | null;
  /** Message laissé au secrétariat au moment de la signature. */
  message: string | null;
}

/** Version signée, en lecture seule (examen du SG, archives). */
export interface SignedDocument extends DocumentSummary {
  reference: string;
  author: { id: number; name: string };
  mandate: { id: number; name: string };
  commission: { id: number; name: string } | null;
  project: { id: number; title: string } | null;
  plannedDate: string | null;
  periodMonth: string | null;
  periodLabel: string | null;
  sections: { position: number; title: string; body: string }[];
  signature: SignatureInfo;
  review: ReviewInfo | null;
  /** Versions signées du document que ce compte peut lire et télécharger. */
  versions: {
    version: number;
    status: DocumentStatus;
    signedAt: string;
    verificationCode: string;
  }[];
}
