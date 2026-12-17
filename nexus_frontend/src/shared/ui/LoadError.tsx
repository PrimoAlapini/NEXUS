import { t } from '@/locales';
import { errorMessage } from '@/shared/api';
import { Alert } from './Alert';
import { Button } from './Button';

interface LoadErrorProps {
  error: unknown;
  onRetry: () => void;
  loading: boolean;
}

/** Chargement impossible : message et bouton pour réessayer. */
export function LoadError({ error, onRetry, loading }: LoadErrorProps) {
  return (
    <div className="space-y-4">
      <Alert tone="danger" title={t('errors.unexpected.title')}>
        {errorMessage(error)}
      </Alert>
      <Button onClick={onRetry} loading={loading}>
        {t('common.retry')}
      </Button>
    </div>
  );
}
