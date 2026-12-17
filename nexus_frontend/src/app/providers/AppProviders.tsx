import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';
import { Toaster } from 'sonner';
import { setUnauthorizedHandler, shouldRetryRequest } from '@/shared/api';
import { sessionQuery } from '@/shared/session';

function createQueryClient() {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: shouldRetryRequest },
      // Une modification n'est jamais rejouée automatiquement (risque de doublon).
      mutations: { retry: false },
    },
  });

  // Session expirée pendant l'utilisation : RequireSession renvoie alors à la connexion.
  setUnauthorizedHandler(() => {
    if (queryClient.getQueryData(sessionQuery.queryKey)) {
      queryClient.setQueryData(sessionQuery.queryKey, null);
    }
  });
  return queryClient;
}

export function AppProviders({ children }: { children: ReactNode }) {
  const [queryClient] = useState(createQueryClient);

  return (
    <QueryClientProvider client={queryClient}>
      {children}
      <Toaster position="top-center" richColors />
    </QueryClientProvider>
  );
}
