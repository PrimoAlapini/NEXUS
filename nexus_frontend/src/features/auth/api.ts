import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiClient, ApiError, ensureCsrfCookie, toApiError } from '@/shared/api';
import type { User } from '@/shared/domain';
import { setSession } from '@/shared/session';
import type { ActivationValues, ChangePasswordValues, LoginValues } from './schemas';

/** Compte visé par un lien d'activation. `organisation` : null pour un Super Admin. */
export interface Invitation {
  email: string;
  organisation: string | null;
}

/** Requête sans session : on demande d'abord le cookie CSRF. */
async function publicPost<T>(url: string, body: object): Promise<T> {
  try {
    await ensureCsrfCookie();
  } catch (error) {
    throw toApiError(error);
  }
  return (await apiClient.post<T>(url, body)).data;
}

/** Le lien reçu par e-mail a expiré, a déjà servi ou n'existe pas. */
export function isLinkExpired(error: unknown): boolean {
  return error instanceof ApiError && error.code === 'link_expired';
}

export function useLogin() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (values: LoginValues) => publicPost<User>('/auth/login', values),
    onSuccess: (user) => setSession(queryClient, user),
  });
}

export function useInvitation(token: string) {
  return useQuery({
    queryKey: ['invitation', token],
    queryFn: () => publicPost<Invitation>('/auth/invitation', { token }),
    enabled: token !== '',
    // Vérifié une seule fois : le lien ne doit pas « expirer » à l'écran pendant la saisie.
    staleTime: Infinity,
  });
}

export function useActivation(token: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ firstName, lastName, password }: ActivationValues) =>
      publicPost<User>('/auth/activation', { token, firstName, lastName, password }),
    onSuccess: (user) => setSession(queryClient, user),
  });
}

export function useForgotPassword() {
  return useMutation({
    mutationFn: (email: string) => publicPost<void>('/auth/password/forgot', { email }),
  });
}

export function useResetLink(token: string) {
  return useQuery({
    queryKey: ['reset-link', token],
    queryFn: async () => {
      await publicPost<void>('/auth/password/check', { token });
      return true;
    },
    enabled: token !== '',
    staleTime: Infinity,
  });
}

/** Le serveur ferme toutes les sessions du compte, y compris celle de ce navigateur. */
export function useResetPassword(token: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (password: string) => publicPost<void>('/auth/password/reset', { token, password }),
    onSuccess: () => queryClient.removeQueries({ queryKey: ['session'] }),
  });
}

export function useChangePassword() {
  return useMutation({
    mutationFn: ({ currentPassword, newPassword }: ChangePasswordValues) =>
      apiClient.put('/auth/password', { currentPassword, newPassword }),
  });
}
