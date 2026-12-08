import fr from './fr.json';

type Dictionary = typeof fr;

type Leaves<T> = {
  [K in keyof T & string]: T[K] extends string ? K : `${K}.${Leaves<T[K]>}`;
}[keyof T & string];

/** Toutes les clés de texte valides, vérifiées à la compilation. */
export type LocaleKey = Leaves<Dictionary>;

/**
 * Renvoie un texte français. Les variables s'écrivent {nom} dans fr.json.
 * Exemple : t('health.environment', { mode: 'dev' })
 */
export function t(key: LocaleKey, params?: Record<string, string | number>): string {
  const value = key
    .split('.')
    .reduce<unknown>(
      (node, part) =>
        node && typeof node === 'object' ? (node as Record<string, unknown>)[part] : undefined,
      fr,
    );

  if (typeof value !== 'string') return key;
  if (!params) return value;

  return value.replace(/\{(\w+)\}/g, (_match, name: string) => String(params[name] ?? `{${name}}`));
}
