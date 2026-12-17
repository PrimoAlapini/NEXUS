import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { t } from '@/locales';
import { errorMessage } from '@/shared/api';
import { ROUTES } from '@/shared/config/routes';
import { useSession } from '@/shared/session';
import { Alert } from '@/shared/ui/Alert';
import { Button } from '@/shared/ui/Button';
import { Spinner } from '@/shared/ui/Spinner';

/**
 * Porte des espaces connectés : sans session, renvoie à la connexion en retenant la page demandée.
 * Le vrai contrôle est côté serveur ; ici, on évite seulement d'afficher une page inutilisable.
 */
export function RequireSession() {
  const { data: user, error, isPending, isFetching, refetch } = useSession();
  const location = useLocation();

  if (user) return <Outlet />;
  if (isPending) return <Spinner fullPage />;

  if (error) {
    return (
      <main className="mx-auto max-w-md space-y-4 px-4 py-16">
        <Alert tone="danger" title={t('errors.unexpected.title')}>
          {errorMessage(error)}
        </Alert>
        <Button onClick={() => void refetch()} loading={isFetching}>
          {t('common.retry')}
        </Button>
      </main>
    );
  }

  return (
    <Navigate to={ROUTES.login} replace state={{ from: location.pathname + location.search }} />
  );
}
