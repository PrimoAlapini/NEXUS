import axios from 'axios';

export type ApiErrorKind =
  'unauthenticated' | 'forbidden' | 'notFound' | 'validation' | 'network' | 'server' | 'unknown';

/** Erreur unique pour toute l'app : tout ce qui sort du client API est une ApiError. */
export class ApiError extends Error {
  readonly kind: ApiErrorKind;
  /** Code HTTP, ou null si la requête n'a pas reçu de réponse (réseau coupé, etc.). */
  readonly status: number | null;
  /** Erreurs par champ renvoyées par Laravel (422), ex. { email: ['…'] }. */
  readonly fieldErrors: Record<string, string[]>;

  constructor(
    message: string,
    options: { kind: ApiErrorKind; status: number | null; fieldErrors?: Record<string, string[]> },
  ) {
    super(message);
    this.name = 'ApiError';
    this.kind = options.kind;
    this.status = options.status;
    this.fieldErrors = options.fieldErrors ?? {};
  }
}

function kindFromStatus(status: number): ApiErrorKind {
  if (status === 401 || status === 419) return 'unauthenticated';
  if (status === 403) return 'forbidden';
  if (status === 404) return 'notFound';
  if (status === 422) return 'validation';
  if (status >= 500) return 'server';
  return 'unknown';
}

/** Format d'erreur standard de Laravel. */
interface LaravelErrorBody {
  message?: string;
  errors?: Record<string, string[]>;
}

/** Transforme n'importe quelle erreur (Axios ou autre) en ApiError. */
export function toApiError(error: unknown): ApiError {
  if (error instanceof ApiError) return error;

  if (axios.isAxiosError<LaravelErrorBody>(error)) {
    if (!error.response) {
      return new ApiError(error.message, { kind: 'network', status: null });
    }
    const { status, data } = error.response;
    return new ApiError(data?.message ?? error.message, {
      kind: kindFromStatus(status),
      status,
      fieldErrors: data?.errors,
    });
  }

  return new ApiError(error instanceof Error ? error.message : 'Erreur inconnue', {
    kind: 'unknown',
    status: null,
  });
}
