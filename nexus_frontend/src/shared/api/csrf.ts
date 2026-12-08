import axios from 'axios';
import { env } from '@/shared/config/env';

/** Cookie posé par l'API, lisible par le navigateur, qui contient le jeton CSRF. */
export const CSRF_COOKIE_NAME = 'nexus_csrf';

/** En-tête dans lequel le jeton CSRF est renvoyé à chaque requête qui modifie des données. */
export const CSRF_HEADER_NAME = 'X-CSRF-Token';

/**
 * Demande à l'API un nouveau cookie CSRF (`GET /api/auth/csrf`, réponse 204).
 * À appeler avant la première requête qui modifie des données (par exemple la connexion).
 * Utilise Axios « nu » : pas d'intercepteurs ici.
 */
export async function ensureCsrfCookie(): Promise<void> {
  await axios.get(`${env.apiUrl}/api/auth/csrf`, { withCredentials: true });
}
