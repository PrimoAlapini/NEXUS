import type { FieldValues, Path, UseFormSetError } from 'react-hook-form';
import { errorMessage, toApiError } from '@/shared/api';

/**
 * Reporte une erreur de l'API dans un formulaire : sous chaque champ concerné (422),
 * sinon en tête du formulaire (`errors.root`).
 */
export function applyApiError<T extends FieldValues>(
  error: unknown,
  setError: UseFormSetError<T>,
  fields: readonly Path<T>[],
): void {
  const { fieldErrors } = toApiError(error);
  const known = fields.filter((field) => fieldErrors[field]?.length);
  known.forEach((field) => setError(field, { message: fieldErrors[field]?.[0] }));
  if (known.length === 0) setError('root', { message: errorMessage(error) });
}
