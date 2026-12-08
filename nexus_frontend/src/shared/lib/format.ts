const longDate = new Intl.DateTimeFormat('fr-FR', { dateStyle: 'long' });

/** Date en toutes lettres : « 18 novembre 2026 ». Accepte une date ISO (2026-11-18). */
export function formatDate(value: Date | string): string {
  return longDate.format(typeof value === 'string' ? new Date(value) : value);
}
