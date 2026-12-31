import {
  queryOptions,
  useMutation,
  useQuery,
  useQueryClient,
  type QueryClient,
} from '@tanstack/react-query';
import { apiClient } from '@/shared/api';
import type { NewOrganisationValues } from './schemas';
import type { GeneralModel, PlatformOrganisation } from './types';

const PATH = '/admin/organisations';

const listQuery = queryOptions({
  queryKey: ['platform', 'organisations'],
  queryFn: async () => (await apiClient.get<PlatformOrganisation[]>(PATH)).data,
});

const detailQuery = (id: string) =>
  queryOptions({
    queryKey: ['platform', 'organisation', id],
    queryFn: async () => (await apiClient.get<PlatformOrganisation>(`${PATH}/${id}`)).data,
  });

/** L'API renvoie la fiche à jour après chaque action : on l'affiche sans la redemander. */
function store(queryClient: QueryClient, organisation: PlatformOrganisation) {
  queryClient.setQueryData(detailQuery(String(organisation.id)).queryKey, organisation);
  void queryClient.invalidateQueries({ queryKey: listQuery.queryKey });
}

export function useOrganisations() {
  return useQuery(listQuery);
}

/** L'identifiant vient de l'adresse : seul un nombre est envoyé à l'API. */
export const isOrganisationId = (id: string) => /^[1-9]\d{0,14}$/.test(id);

export function useOrganisation(id: string) {
  return useQuery({ ...detailQuery(id), enabled: isOrganisationId(id) });
}

export function useCreateOrganisation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (values: NewOrganisationValues) =>
      (await apiClient.post<PlatformOrganisation>(PATH, values)).data,
    onSuccess: (organisation) => store(queryClient, organisation),
  });
}

export type OrganisationAction = 'invitation' | 'disable' | 'enable';

/** Renvoyer l'invitation du SG, désactiver ou réactiver l'espace. */
export function useOrganisationAction(id: number) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (action: OrganisationAction) =>
      (await apiClient.post<PlatformOrganisation>(`${PATH}/${id}/${action}`)).data,
    onSuccess: (organisation) => store(queryClient, organisation),
    // Refus (ex. le SG vient d'activer son compte) : la fiche affichée n'est plus à jour.
    onError: () => {
      void queryClient.invalidateQueries({ queryKey: detailQuery(String(id)).queryKey });
    },
  });
}

export function useDeleteOrganisation(id: number) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => apiClient.delete(`${PATH}/${id}`),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: listQuery.queryKey });
    },
  });
}

// ── Modèles généraux (YAML) ──

const MODELS_PATH = '/admin/models';
const modelsKey = ['platform', 'models'] as const;

export function useGeneralModels() {
  return useQuery({
    queryKey: modelsKey,
    queryFn: async () => (await apiClient.get<GeneralModel[]>(MODELS_PATH)).data,
  });
}

function useModelMutation<T, R>(run: (input: T) => Promise<R>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: run,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: modelsKey }),
  });
}

/** Le YAML part tel quel dans le corps ; son `document_type` dit quel modèle il remplace. */
export const useUploadModel = () =>
  useModelMutation(
    async (file: File) =>
      (
        await apiClient.post<GeneralModel>(MODELS_PATH, file, {
          headers: {
            'Content-Type': 'application/yaml',
            'X-File-Name': encodeURIComponent(file.name),
          },
        })
      ).data,
  );

export const useActivateModel = () =>
  useModelMutation(async (id: number) => apiClient.post(`${MODELS_PATH}/${id}/activate`));

export const useDeleteModel = () =>
  useModelMutation(async (id: number) => apiClient.delete(`${MODELS_PATH}/${id}`));

/** Télécharge le YAML d'une version, à modifier puis à téléverser de nouveau. */
export async function downloadModel(model: GeneralModel) {
  const response = await apiClient.get<Blob>(`${MODELS_PATH}/${model.id}/source`, {
    responseType: 'blob',
  });
  const url = URL.createObjectURL(response.data);
  const link = document.createElement('a');
  link.href = url;
  link.download = model.fileName;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
