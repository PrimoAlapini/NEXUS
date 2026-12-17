import {
  queryOptions,
  useMutation,
  useQuery,
  useQueryClient,
  type QueryClient,
} from '@tanstack/react-query';
import { apiClient } from '@/shared/api';
import type { NewOrganisationValues } from './schemas';
import type { PlatformOrganisation } from './types';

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
