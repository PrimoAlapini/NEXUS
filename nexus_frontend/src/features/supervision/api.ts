import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toStatus } from '@/features/documents';
import { apiClient } from '@/shared/api';
import type { DocumentType } from '@/shared/domain';
import type { SignedDocument, SignedSummary } from './types';

/* File « À valider », décisions du SG et archives. Clés : « submissions » et « archives ». */

const keys = {
  queue: ['submissions', 'queue'],
  submission: (id: number) => ['submissions', 'detail', id],
  archives: (type: DocumentType | '', search: string) => ['archives', 'list', type, search],
  archive: (id: number, version: number | null) => ['archives', 'detail', id, version],
} as const;

const adaptSummary = (row: SignedSummary): SignedSummary => ({
  ...row,
  status: toStatus(row.status),
});

/** Statuts au format de l'interface ; `updatedAt` : la décision, sinon la signature. */
function adaptDocument(document: Omit<SignedDocument, 'updatedAt'>): SignedDocument {
  return {
    ...document,
    status: toStatus(document.status),
    updatedAt: document.review?.decidedAt ?? document.signature.signedAt,
    versions: document.versions.map((version) => ({
      ...version,
      status: toStatus(version.status),
    })),
  };
}

export const useSubmissions = (enabled = true) =>
  useQuery({
    queryKey: keys.queue,
    queryFn: async () =>
      (await apiClient.get<SignedSummary[]>('/submissions')).data.map(adaptSummary),
    enabled,
  });

export const useSubmission = (id: number) =>
  useQuery({
    queryKey: keys.submission(id),
    queryFn: async () =>
      adaptDocument((await apiClient.get<SignedDocument>(`/submissions/${id}`)).data),
    enabled: id > 0,
  });

/** Décision du SG : la file, les archives et les documents sont relus. */
function useDecision<T>(id: number, request: (input: T) => Promise<SignedDocument>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: T) => adaptDocument(await request(input)),
    onSuccess: (document) => {
      queryClient.setQueryData(keys.submission(id), document);
      void queryClient.invalidateQueries({ queryKey: keys.queue });
      void queryClient.invalidateQueries({ queryKey: ['archives'] });
      void queryClient.invalidateQueries({ queryKey: ['documents'] });
    },
  });
}

export const useArchiveSubmission = (id: number) =>
  useDecision(
    id,
    async () => (await apiClient.post<SignedDocument>(`/submissions/${id}/archive`)).data,
  );

export const useRequestCorrection = (id: number) =>
  useDecision(
    id,
    async (reason: string) =>
      (await apiClient.post<SignedDocument>(`/submissions/${id}/correction`, { reason })).data,
  );

export const useArchives = (type: DocumentType | '' = '', search = '') =>
  useQuery({
    queryKey: keys.archives(type, search),
    queryFn: async () => {
      const params = { ...(type && { type }), ...(search && { search }) };
      return (await apiClient.get<SignedSummary[]>('/archives', { params })).data.map(adaptSummary);
    },
    placeholderData: keepPreviousData,
  });

/** Une version archivée ; sans `version`, la dernière archivée du document. */
export const useArchive = (id: number, version: number | null) =>
  useQuery({
    queryKey: keys.archive(id, version),
    queryFn: async () =>
      adaptDocument(
        (
          await apiClient.get<SignedDocument>(`/archives/${id}`, {
            params: version ? { version } : {},
          })
        ).data,
      ),
    enabled: id > 0,
  });
