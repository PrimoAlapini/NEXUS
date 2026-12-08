import { ApiError } from './errors';

/** Nombre maximal de nouvelles tentatives pour une requête qui échoue. */
export const MAX_QUERY_RETRIES = 2;

/**
 * Règle de nouvelle tentative pour TanStack Query.
 * Une erreur 4xx (401, 403, 404, 422…) ne changera pas en réessayant : on abandonne tout de suite.
 * On ne réessaie que les pannes réseau et les erreurs serveur (5xx).
 */
export function shouldRetryRequest(failureCount: number, error: unknown): boolean {
  if (failureCount >= MAX_QUERY_RETRIES) return false;
  if (error instanceof ApiError) return error.kind === 'network' || error.kind === 'server';
  return true;
}
