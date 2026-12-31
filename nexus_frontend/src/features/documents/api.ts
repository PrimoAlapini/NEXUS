import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '@/shared/api';
import { env } from '@/shared/config/env';
import type { Commission, DocumentStatus, DocumentType } from '@/shared/domain';
import type {
  ActiveTemplate,
  AnswerValue,
  DocumentDetail,
  DocumentSummary,
  NewDocumentInput,
  QuestionAnswer,
} from './types';

/* Appels des documents (côté auteur). Les clés commencent par « documents ». */

const keys = {
  list: (type: DocumentType | '', search: string) => ['documents', 'list', type, search],
  detail: (id: number) => ['documents', 'detail', id],
  projects: ['documents', 'projects'],
  proxyModel: ['documents', 'proxy-model'],
  templates: ['documents', 'templates'],
  commissions: (mandateId: number) => ['documents', 'commissions', mandateId],
} as const;

/** Word signé d'une version, ouvert comme un lien : le navigateur envoie le cookie de session. */
export const versionFileUrl = (id: number, version: number) =>
  `${env.apiUrl}/api/documents/${id}/versions/${version}/file`;

/** Tracé de la signature d'une version. */
export const signatureImageUrl = (id: number, version: number) =>
  `${env.apiUrl}/api/documents/${id}/versions/${version}/signature`;

/** L'API écrit `to_correct` ; l'interface, `toCorrect`. */
export const toStatus = (status: string): DocumentStatus =>
  status === 'to_correct' ? 'toCorrect' : (status as DocumentStatus);

function adapt<T extends { status: string }>(item: T): T & { status: DocumentStatus } {
  return { ...item, status: toStatus(item.status) };
}

function adaptDetail(detail: DocumentDetail): DocumentDetail {
  return {
    ...adapt(detail),
    versions: detail.versions.map((version) => adapt(version)),
  };
}

export const useDocuments = (type: DocumentType | '' = '', search = '') =>
  useQuery({
    queryKey: keys.list(type, search),
    queryFn: async () => {
      const params = { ...(type && { type }), ...(search && { search }) };
      const { data } = await apiClient.get<DocumentSummary[]>('/documents', { params });
      return data.map(adapt);
    },
    placeholderData: keepPreviousData,
  });

export const useDocument = (id: number) =>
  useQuery({
    queryKey: keys.detail(id),
    queryFn: async () =>
      adaptDetail((await apiClient.get<DocumentDetail>(`/documents/${id}`)).data),
  });

export const useProjects = (enabled: boolean) =>
  useQuery({
    queryKey: keys.projects,
    queryFn: async () =>
      (await apiClient.get<{ id: number; title: string }[]>('/documents/projects')).data,
    enabled,
  });

export const useActiveTemplates = () =>
  useQuery({
    queryKey: keys.templates,
    queryFn: async () => (await apiClient.get<ActiveTemplate[]>('/documents/templates')).data,
  });

/** Commissions du mandat actif, proposées pour un document de projet. */
export const useMandateCommissions = (mandateId: number | undefined) =>
  useQuery({
    queryKey: keys.commissions(mandateId ?? 0),
    queryFn: async () =>
      (await apiClient.get<Commission[]>(`/mandates/${mandateId}/commissions`)).data,
    enabled: mandateId !== undefined,
  });

/** Chaque changement renvoie le document : on le pose dans le cache et la liste est relue. */
function useDocumentChange<T>(id: number, request: (input: T) => Promise<DocumentDetail>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: T) => adaptDetail(await request(input)),
    onSuccess: (detail) => {
      queryClient.setQueryData(keys.detail(id), detail);
      void queryClient.invalidateQueries({ queryKey: ['documents', 'list'] });
    },
  });
}

export function useCreateDocument() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: NewDocumentInput) =>
      adaptDetail((await apiClient.post<DocumentDetail>('/documents', input)).data),
    onSuccess: (detail) => {
      queryClient.setQueryData(keys.detail(detail.id), detail);
      void queryClient.invalidateQueries({ queryKey: ['documents', 'list'] });
      void queryClient.invalidateQueries({ queryKey: keys.projects });
    },
  });
}

export const useSaveAnswers = (id: number) =>
  useDocumentChange(
    id,
    async (answers: { code: string; value: AnswerValue }[]) =>
      (await apiClient.put<DocumentDetail>(`/documents/${id}/answers`, { answers })).data,
  );

export const useWriteDraft = (id: number) =>
  useDocumentChange(
    id,
    async () => (await apiClient.post<DocumentDetail>(`/documents/${id}/draft`)).data,
  );

export const useSaveSections = (id: number) =>
  useDocumentChange(
    id,
    async (sections: { position: number; body: string }[]) =>
      (await apiClient.put<DocumentDetail>(`/documents/${id}/sections`, { sections })).data,
  );

export const useValidateDraft = (id: number) =>
  useDocumentChange(
    id,
    async () => (await apiClient.post<DocumentDetail>(`/documents/${id}/validate`)).data,
  );

export const useReopenDraft = (id: number) =>
  useDocumentChange(
    id,
    async () => (await apiClient.post<DocumentDetail>(`/documents/${id}/reopen`)).data,
  );

/** Signature de la version prête : elle part au secrétariat. */
export function useSignDocument(id: number) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: { image: string; consent: boolean; message: string | null }) =>
      adaptDetail((await apiClient.post<DocumentDetail>(`/documents/${id}/sign`, input)).data),
    onSuccess: (detail) => {
      queryClient.setQueryData(keys.detail(id), detail);
      void queryClient.invalidateQueries({ queryKey: ['documents', 'list'] });
      void queryClient.invalidateQueries({ queryKey: ['submissions'] });
    },
  });
}

/** Version suivante, après une correction demandée ou une archive. */
export const useCreateVersion = (id: number) =>
  useDocumentChange(
    id,
    async () => (await apiClient.post<DocumentDetail>(`/documents/${id}/versions`)).data,
  );

export function useDeleteDocument(id: number) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => apiClient.delete(`/documents/${id}`),
    // La page du document est quittée aussitôt : il disparaît des listes, qui sont relues.
    onSuccess: () => {
      queryClient.setQueriesData<DocumentSummary[]>({ queryKey: ['documents', 'list'] }, (list) =>
        list?.filter((document) => document.id !== id),
      );
      void queryClient.invalidateQueries({ queryKey: ['documents', 'list'] });
      void queryClient.invalidateQueries({ queryKey: keys.projects });
    },
  });
}

/** Formulaire de la procuration : les champs du modèle publié par le Super Admin. */
export interface ProxyModel {
  version: number;
  fields: QuestionAnswer[];
  fixedText: string;
}

export const useProxyModel = () =>
  useQuery({
    queryKey: keys.proxyModel,
    queryFn: async () => (await apiClient.get<ProxyModel>('/proxies/model')).data,
  });

export interface ProxyInput {
  /** Valeur de chaque champ, par code (ex. beneficiaire_nom). */
  values: Record<string, string | null>;
}

/** Procuration : l'API renvoie le Word, que le navigateur télécharge. Rien n'est enregistré. */
export const useGenerateProxy = () =>
  useMutation({
    mutationFn: async (input: ProxyInput) => {
      const response = await apiClient.post<Blob>('/proxies', input, { responseType: 'blob' });
      const disposition = String(response.headers['content-disposition'] ?? '');
      const name = /filename="([^"]+)"/.exec(disposition)?.[1] ?? 'procuration.docx';
      const url = URL.createObjectURL(response.data);
      const link = document.createElement('a');
      link.href = url;
      link.download = name;
      link.click();
      // Laisser au navigateur le temps de lancer le téléchargement.
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      return name;
    },
  });
