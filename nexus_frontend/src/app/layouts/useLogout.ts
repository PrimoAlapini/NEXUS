import { useMutation } from '@tanstack/react-query';
import { toast } from 'sonner';
import { apiClient, errorMessage } from '@/shared/api';
import { ROUTES } from '@/shared/config/routes';

/**
 * Déconnexion. La page est rechargée : rien du compte précédent ne reste en mémoire,
 * et le compte suivant n'est pas renvoyé sur la page qu'il consultait.
 */
export function useLogout() {
  return useMutation({
    mutationFn: () => apiClient.post('/auth/logout'),
    onSuccess: () => window.location.assign(ROUTES.login),
    onError: (error) => toast.error(errorMessage(error)),
  });
}
