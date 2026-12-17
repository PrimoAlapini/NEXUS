import { t } from '@/locales';
import { toApiError } from './errors';

/** Texte à montrer à l'utilisateur. Les pannes, sans message de l'API, ont un texte français. */
export function errorMessage(error: unknown): string {
  const { kind, message } = toApiError(error);
  if (kind === 'network') return t('errors.network');
  if (kind === 'server') return t('errors.server');
  return message;
}
