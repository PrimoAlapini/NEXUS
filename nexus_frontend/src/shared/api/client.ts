import axios from 'axios';
import { env } from '@/shared/config/env';
import { CSRF_COOKIE_NAME, CSRF_HEADER_NAME } from './csrf';
import { setupInterceptors } from './interceptors';

/**
 * Client pour toutes les routes /api/* de l'API FastAPI.
 * Session par cookie HttpOnly (withCredentials). Protection CSRF en « double cookie » :
 * Axios lit le cookie `nexus_csrf` et renvoie sa valeur dans l'en-tête `X-CSRF-Token`.
 */
export const apiClient = axios.create({
  baseURL: `${env.apiUrl}/api`,
  withCredentials: true,
  withXSRFToken: true,
  xsrfCookieName: CSRF_COOKIE_NAME,
  xsrfHeaderName: CSRF_HEADER_NAME,
  headers: { Accept: 'application/json' },
});

setupInterceptors(apiClient);
