import axios, { type AxiosInstance, type InternalAxiosRequestConfig } from 'axios';
import { ensureCsrfCookie } from './csrf';
import { toApiError } from './errors';

type UnauthorizedHandler = () => void;

let unauthorizedHandler: UnauthorizedHandler | null = null;

/**
 * Enregistre ce qui doit se passer quand l'API répond 401 (session expirée ou absente).
 * C'est l'app qui l'appelle (par exemple pour vider la session) : shared ne connaît
 * ni l'authentification ni le routeur.
 */
export function setUnauthorizedHandler(handler: UnauthorizedHandler | null): void {
  unauthorizedHandler = handler;
}

type RetriableConfig = InternalAxiosRequestConfig & { _csrfRetried?: boolean };

/** Branche les intercepteurs de réponse sur un client Axios. */
export function setupInterceptors(client: AxiosInstance): void {
  client.interceptors.response.use(
    (response) => response,
    async (error: unknown) => {
      if (axios.isAxiosError(error) && error.config) {
        const config = error.config as RetriableConfig;
        const status = error.response?.status;

        // 419 : jeton CSRF expiré. On le renouvelle et on rejoue la requête, une seule fois.
        if (status === 419 && !config._csrfRetried) {
          config._csrfRetried = true;
          try {
            await ensureCsrfCookie();
          } catch (csrfError) {
            // Le renouvellement a échoué (réseau, serveur) : on reste fidèle au contrat ApiError.
            throw toApiError(csrfError);
          }
          return client.request(config);
        }

        // 401 : l'app décide quoi faire (vider la session, rediriger…).
        if (status === 401) unauthorizedHandler?.();
      }

      // Tout le reste du code ne voit que des ApiError.
      throw toApiError(error);
    },
  );
}
