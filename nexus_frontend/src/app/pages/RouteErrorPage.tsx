import { isRouteErrorResponse, Link, useRouteError } from 'react-router-dom';
import { t } from '@/locales';
import { env } from '@/shared/config/env';
import { Button } from '@/shared/ui/Button';
import { ROUTES } from '@/shared/config/routes';

/**
 * Affichée par le routeur quand une page plante (erreur de rendu, module introuvable après
 * un déploiement…). Volontairement autonome : elle remplace le layout qui a échoué.
 */
export function RouteErrorPage() {
  const error = useRouteError();
  const isNotFound = isRouteErrorResponse(error) && error.status === 404;

  if (env.isDev) console.error(error);

  return (
    <main className="mx-auto max-w-3xl space-y-3 px-4 py-10">
      <h1 className="text-xl font-semibold">
        {t(isNotFound ? 'errors.notFound.title' : 'errors.unexpected.title')}
      </h1>
      <p className="text-muted">
        {t(isNotFound ? 'errors.notFound.description' : 'errors.unexpected.description')}
      </p>
      <div className="flex flex-wrap gap-3">
        {!isNotFound && (
          <Button onClick={() => window.location.reload()}>{t('common.retry')}</Button>
        )}
        <Link
          to={ROUTES.home}
          className="inline-flex h-10 items-center px-4 text-sm font-medium text-muted underline underline-offset-4"
        >
          {t('errors.backHome')}
        </Link>
      </div>
    </main>
  );
}
