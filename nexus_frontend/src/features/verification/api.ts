import { useQuery } from '@tanstack/react-query';
import { apiClient } from '@/shared/api';
import type { DocumentType } from '@/shared/domain';

/** Ce que l'API dit d'un code reconnu : jamais le contenu du document. */
export interface Verification {
  code: string;
  organisation: string;
  documentType: Exclude<DocumentType, 'PRO'>;
  reference: string;
  signerName: string;
  signerRole: string;
  signedAt: string;
  version: number;
  /** Empreinte SHA-256 du Word signé. */
  sha256: string;
  /** Une version plus récente du même document a été signée. */
  replaced: boolean;
  latestVersion: number;
}

/** « abcd efgh » → « ABCD-EFGH » ; null si ce n'est pas un code possible (comme l'API). */
export function normaliseCode(raw: string): string | null {
  const compact = raw.replace(/[\s-]/g, '').toUpperCase();
  return /^[A-Z0-9]{8}$/.test(compact) ? `${compact.slice(0, 4)}-${compact.slice(4)}` : null;
}

export const useVerification = (code: string | null) =>
  useQuery({
    queryKey: ['verification', code],
    queryFn: async () =>
      (await apiClient.get<Verification>(`/verification/${encodeURIComponent(code ?? '')}`)).data,
    enabled: code !== null,
    // Chaque appel compte dans la limite de l'adresse IP : pas de nouvel essai automatique.
    retry: false,
    staleTime: 60_000,
  });

/** Empreinte SHA-256 d'un fichier, calculée dans le navigateur : le fichier n'est jamais envoyé. */
export async function fileSha256(file: File): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', await file.arrayBuffer());
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
}
