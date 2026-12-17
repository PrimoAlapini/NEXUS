import { queryOptions, useQuery, type QueryClient } from '@tanstack/react-query';
import { apiClient, ApiError } from '@/shared/api';
import type { Organisation, User } from '@/shared/domain';

/**
 * La session : le compte connecté (`GET /api/auth/me`), ou null si personne n'est connecté.
 * Le jeton de session est dans un cookie HttpOnly : le JavaScript ne le voit jamais.
 */
export const sessionQuery = queryOptions({
  queryKey: ['session'],
  queryFn: async (): Promise<User | null> => {
    try {
      return (await apiClient.get<User>('/auth/me')).data;
    } catch (error) {
      if (error instanceof ApiError && error.kind === 'unauthenticated') return null;
      throw error;
    }
  },
  // Les rôles peuvent changer (affectations, mandat) : relus au retour sur l'onglet.
  staleTime: 60_000,
});

export function useSession() {
  return useQuery(sessionQuery);
}

/** Change de compte (ou déconnecte avec null) et oublie les données du compte précédent. */
export function setSession(queryClient: QueryClient, user: User | null): void {
  queryClient.removeQueries({
    predicate: (query) => query.queryKey[0] !== sessionQuery.queryKey[0],
  });
  queryClient.setQueryData(sessionQuery.queryKey, user);
}

/** Le compte connecté. À utiliser dans les espaces connectés, protégés par `RequireSession`. */
export function useCurrentUser(): User {
  const { data } = useSession();
  if (!data) throw new Error('useCurrentUser est utilisé hors d’un espace connecté.');
  return data;
}

/** L'organisation du compte connecté. À utiliser dans l'espace organisation seulement. */
export function useCurrentOrganisation(): Organisation {
  const { organisation } = useCurrentUser();
  if (!organisation) throw new Error('Ce compte n’appartient à aucune organisation.');
  return organisation;
}
