import { queryOptions, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '@/shared/api';
import { env } from '@/shared/config/env';
import { sessionQuery } from '@/shared/session';
import type { DocumentType } from '@/shared/domain';
import type { DraftCommission } from './commissions';
import type {
  Mandate,
  OnboardingState,
  OrganisationSettings,
  SavedCommission,
  Template,
  TemplateQuestion,
  TemplateSlot,
} from './types';

/* Appels de la configuration (SG). Les clés commencent par « configuration ». */

const keys = {
  organisation: ['configuration', 'organisation'],
  meetingTypes: ['configuration', 'meeting-types'],
  mandates: ['configuration', 'mandates'],
  commissions: (mandateId: number) => ['configuration', 'commissions', mandateId],
  templates: ['configuration', 'templates'],
  onboarding: ['configuration', 'onboarding'],
} as const;

const get = async <T>(url: string) => (await apiClient.get<T>(url)).data;

export const organisationQuery = queryOptions({
  queryKey: keys.organisation,
  queryFn: () => get<OrganisationSettings>('/organisation'),
});
export const mandatesQuery = queryOptions({
  queryKey: keys.mandates,
  queryFn: () => get<Mandate[]>('/mandates'),
});
export const commissionsQuery = (mandateId: number) =>
  queryOptions({
    queryKey: keys.commissions(mandateId),
    queryFn: () => get<SavedCommission[]>(`/mandates/${mandateId}/commissions`),
  });

export const useOrganisationSettings = () => useQuery(organisationQuery);
export const useMandates = () => useQuery(mandatesQuery);
export const useCommissions = (mandateId: number | undefined) =>
  useQuery({ ...commissionsQuery(mandateId ?? 0), enabled: mandateId !== undefined });
export const useMeetingTypes = () =>
  useQuery({
    queryKey: keys.meetingTypes,
    queryFn: async () => (await get<{ names: string[] }>('/organisation/meeting-types')).names,
  });
export const useTemplates = () =>
  useQuery({ queryKey: keys.templates, queryFn: () => get<TemplateSlot[]>('/templates') });
export const useOnboarding = () =>
  useQuery({ queryKey: keys.onboarding, queryFn: () => get<OnboardingState>('/onboarding') });

/** Adresse complète du logo, pour une balise <img>. */
export const logoSource = (logoUrl: string) => `${env.apiUrl}${logoUrl}`;

/** Fichier envoyé tel quel dans le corps : l'API le lit sans formulaire multipart. */
function sendFile<T>(method: 'post' | 'put', url: string, file: File) {
  return apiClient.request<T>({
    method,
    url,
    data: file,
    headers: {
      'Content-Type': file.type || 'application/octet-stream',
      'X-File-Name': encodeURIComponent(file.name),
    },
  });
}

/** Après chaque enregistrement : le compte connecté (nom, mandat, rôles) est relu aussi. */
function useRefresh() {
  const queryClient = useQueryClient();
  return (...queryKeys: (readonly unknown[])[]) => {
    for (const queryKey of [...queryKeys, sessionQuery.queryKey, keys.onboarding]) {
      void queryClient.invalidateQueries({ queryKey });
    }
  };
}

export interface IdentityValues {
  name: string;
  currency: string;
  commissionLabel: string;
  commissionHeadLabel: string;
  validatorLabel: string;
}

export function useSaveIdentity() {
  const queryClient = useQueryClient();
  const refresh = useRefresh();
  return useMutation({
    mutationFn: async (values: IdentityValues) =>
      (await apiClient.put<OrganisationSettings>('/organisation', values)).data,
    onSuccess: (organisation) => {
      queryClient.setQueryData(keys.organisation, organisation);
      refresh();
    },
  });
}

export function useLogo() {
  const queryClient = useQueryClient();
  const store = (organisation: OrganisationSettings) =>
    queryClient.setQueryData(keys.organisation, organisation);
  return {
    upload: useMutation({
      mutationFn: async (file: File) =>
        (await sendFile<OrganisationSettings>('put', '/organisation/logo', file)).data,
      onSuccess: store,
    }),
    remove: useMutation({
      mutationFn: async () =>
        (await apiClient.delete<OrganisationSettings>('/organisation/logo')).data,
      onSuccess: store,
    }),
  };
}

export function useSaveMeetingTypes() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (names: string[]) =>
      (await apiClient.put<{ names: string[] }>('/organisation/meeting-types', { names })).data
        .names,
    onSuccess: (names) => queryClient.setQueryData(keys.meetingTypes, names),
  });
}

export interface MandateValues {
  name: string;
  startDate: string;
  endDate: string;
}

/** Crée un mandat, ou modifie celui dont l'identifiant est donné. */
export function useSaveMandate() {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: async ({ id, ...values }: MandateValues & { id?: number }) =>
      (id
        ? await apiClient.put<Mandate>(`/mandates/${id}`, values)
        : await apiClient.post<Mandate>('/mandates', values)
      ).data,
    onSuccess: () => refresh(keys.mandates),
  });
}

export function useActivateMandate() {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: async (id: number) =>
      (await apiClient.post<Mandate>(`/mandates/${id}/activate`)).data,
    onSuccess: () => refresh(keys.mandates),
  });
}

export function useSaveCommissions(mandateId: number | undefined) {
  const queryClient = useQueryClient();
  const refresh = useRefresh();
  return useMutation({
    mutationFn: async (commissions: DraftCommission[]) =>
      (
        await apiClient.put<SavedCommission[]>(`/mandates/${mandateId}/commissions`, {
          commissions: commissions.map(({ id, name }) => ({ id, name: name.trim() })),
        })
      ).data,
    onSuccess: (saved) => {
      if (mandateId !== undefined) queryClient.setQueryData(keys.commissions(mandateId), saved);
      refresh(keys.mandates);
    },
  });
}

export interface TemplateValues {
  documentType: DocumentType;
  title: string;
  /** Absent : le fichier de la version active est gardé. */
  file?: File;
  /** Absent : questions de la version active, sinon questions par défaut du type. */
  questions?: TemplateQuestion[];
}

/** Nouvelle version d'un modèle : envoi du fichier (s'il y en a un), puis de la version. */
export function useSaveTemplate() {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: async ({ file, ...values }: TemplateValues) => {
      const fileId = file
        ? (await sendFile<{ fileId: number }>('post', '/templates/files', file)).data.fileId
        : undefined;
      return (await apiClient.post<Template>('/templates', { ...values, fileId })).data;
    },
    onSuccess: () => refresh(keys.templates),
  });
}

export function useInviteMembers() {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: async (emails: string[]) =>
      (await apiClient.post<{ invited: string[] }>('/members/invitations', { emails })).data
        .invited,
    onSuccess: () => refresh(),
  });
}

export function useCompleteOnboarding() {
  const queryClient = useQueryClient();
  const refresh = useRefresh();
  return useMutation({
    mutationFn: async () => (await apiClient.post<OnboardingState>('/onboarding/complete')).data,
    onSuccess: (state) => {
      queryClient.setQueryData(keys.onboarding, state);
      refresh();
    },
  });
}
