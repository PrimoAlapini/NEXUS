import axios from 'axios';

export type ApiErrorKind =
  'unauthenticated' | 'forbidden' | 'notFound' | 'validation' | 'network' | 'server' | 'unknown';

/** Code renvoyé par l'API quand le jeton CSRF est absent, invalide ou expiré (avec un 403). */
export const CSRF_ERROR_CODE = 'csrf_invalid';

/** Erreur unique pour toute l'app : tout ce qui sort du client API est une ApiError. */
export class ApiError extends Error {
  readonly kind: ApiErrorKind;
  /** Code HTTP, ou null si la requête n'a pas reçu de réponse (réseau coupé, etc.). */
  readonly status: number | null;
  /** Code métier renvoyé par l'API (ex. `account_disabled`), ou null. */
  readonly code: string | null;
  /** Erreurs par champ d'une réponse 422, ex. { email: ['…'] }. */
  readonly fieldErrors: Record<string, string[]>;

  constructor(
    message: string,
    options: {
      kind: ApiErrorKind;
      status: number | null;
      code?: string | null;
      fieldErrors?: Record<string, string[]>;
    },
  ) {
    super(message);
    this.name = 'ApiError';
    this.kind = options.kind;
    this.status = options.status;
    this.code = options.code ?? null;
    this.fieldErrors = options.fieldErrors ?? {};
  }
}

function kindFromStatus(status: number): ApiErrorKind {
  if (status === 401) return 'unauthenticated';
  if (status === 403) return 'forbidden';
  if (status === 404) return 'notFound';
  if (status === 422) return 'validation';
  if (status >= 500) return 'server';
  return 'unknown';
}

/** Une erreur de validation telle que FastAPI (Pydantic) la renvoie dans une 422. */
interface FastApiValidationIssue {
  loc: (string | number)[];
  msg: string;
  type?: string;
}

/**
 * Corps d'erreur de l'API :
 * - erreur métier (`HTTPException`) : `{ detail: "message", code?: "..." }` ;
 * - 422 de validation : `{ detail: [{ loc: ["body", "email"], msg: "...", type: "..." }] }`.
 */
interface FastApiErrorBody {
  detail?: string | FastApiValidationIssue[];
  code?: string;
}

/** Préfixes de `loc` qui indiquent d'où vient la valeur, pas le nom du champ. */
const LOC_SOURCES = new Set(['body', 'query', 'path', 'header', 'cookie']);

/** Regroupe les erreurs de validation par champ : `["body", "address", "city"]` → `address.city`. */
export function toFieldErrors(issues: FastApiValidationIssue[]): Record<string, string[]> {
  const fieldErrors: Record<string, string[]> = {};
  for (const issue of issues) {
    const [first, ...rest] = issue.loc;
    const path = first !== undefined && LOC_SOURCES.has(String(first)) ? rest : issue.loc;
    const field = path.length > 0 ? path.join('.') : '_';
    (fieldErrors[field] ??= []).push(issue.msg);
  }
  return fieldErrors;
}

/** Transforme n'importe quelle erreur (Axios ou autre) en ApiError. */
export function toApiError(error: unknown): ApiError {
  if (error instanceof ApiError) return error;

  if (axios.isAxiosError<FastApiErrorBody>(error)) {
    if (!error.response) {
      return new ApiError(error.message, { kind: 'network', status: null });
    }
    const { status, data } = error.response;
    const detail = data?.detail;

    if (Array.isArray(detail)) {
      return new ApiError(detail[0]?.msg ?? error.message, {
        kind: kindFromStatus(status),
        status,
        code: data?.code,
        fieldErrors: toFieldErrors(detail),
      });
    }

    return new ApiError(typeof detail === 'string' ? detail : error.message, {
      kind: kindFromStatus(status),
      status,
      code: data?.code,
    });
  }

  return new ApiError(error instanceof Error ? error.message : 'Erreur inconnue', {
    kind: 'unknown',
    status: null,
  });
}
