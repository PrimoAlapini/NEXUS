import axios from 'axios';
import { env } from '@/shared/config/env';
import { setupInterceptors } from './interceptors';

/**
 * Client pour toutes les routes /api/*.
 * Sanctum en mode SPA : cookie de session (withCredentials) + jeton CSRF renvoyé
 * automatiquement dans l'en-tête X-XSRF-TOKEN (withXSRFToken).
 */
export const apiClient = axios.create({
  baseURL: `${env.apiUrl}/api`,
  withCredentials: true,
  withXSRFToken: true,
  headers: {
    Accept: 'application/json',
    'X-Requested-With': 'XMLHttpRequest',
  },
});

setupInterceptors(apiClient);
