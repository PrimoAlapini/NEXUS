import axios from 'axios';
import { env } from '@/shared/config/env';

/**
 * Demande à Sanctum le cookie XSRF-TOKEN. À appeler avant la première requête qui modifie
 * des données (par exemple la connexion). Utilise Axios « nu » : pas d'intercepteurs ici.
 */
export async function ensureCsrfCookie(): Promise<void> {
  await axios.get(`${env.apiUrl}/sanctum/csrf-cookie`, { withCredentials: true });
}
