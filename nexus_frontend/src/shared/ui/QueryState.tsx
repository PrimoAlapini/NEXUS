import type { ReactNode } from 'react';
import { LoadError } from '@/shared/ui/LoadError';
import { Spinner } from '@/shared/ui/Spinner';

interface QueryStateProps<T> {
  query: {
    data: T | undefined;
    error: unknown;
    isFetching: boolean;
    refetch: () => unknown;
  };
  children: (data: T) => ReactNode;
}

/** Chargement, erreur avec « Réessayer », puis le contenu. */
export function QueryState<T>({ query, children }: QueryStateProps<T>) {
  if (query.data !== undefined) return children(query.data);
  if (query.error) {
    return (
      <LoadError
        error={query.error}
        onRetry={() => void query.refetch()}
        loading={query.isFetching}
      />
    );
  }
  return (
    <div className="grid place-items-center py-12">
      <Spinner />
    </div>
  );
}
