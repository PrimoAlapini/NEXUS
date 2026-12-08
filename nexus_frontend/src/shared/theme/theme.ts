/**
 * Mode d'affichage (sombre / clair / suivre l'appareil).
 * Petit magasin sans dépendance : React s'y abonne via useSyncExternalStore (voir useTheme).
 *
 * La clé et les valeurs doivent rester identiques au script anti-flash de index.html.
 */

export type ThemePreference = 'dark' | 'light' | 'system';
export type ResolvedTheme = 'dark' | 'light';

export const THEME_STORAGE_KEY = 'nexus-theme';
export const DEFAULT_THEME: ThemePreference = 'dark';

const PREFERENCES: readonly ThemePreference[] = ['dark', 'light', 'system'];
const DARK_QUERY = '(prefers-color-scheme: dark)';

function isPreference(value: unknown): value is ThemePreference {
  return PREFERENCES.includes(value as ThemePreference);
}

function readStoredPreference(): ThemePreference {
  try {
    const stored = localStorage.getItem(THEME_STORAGE_KEY);
    return isPreference(stored) ? stored : DEFAULT_THEME;
  } catch {
    // Stockage bloqué (navigation privée, réglages) : on reste sur le défaut.
    return DEFAULT_THEME;
  }
}

function systemPrefersDark(): boolean {
  return typeof window.matchMedia === 'function' && window.matchMedia(DARK_QUERY).matches;
}

/** Transforme une préférence en mode réellement affiché. */
export function resolveTheme(preference: ThemePreference, prefersDark: boolean): ResolvedTheme {
  if (preference === 'system') return prefersDark ? 'dark' : 'light';
  return preference;
}

export interface ThemeState {
  preference: ThemePreference;
  resolved: ResolvedTheme;
}

let state: ThemeState = {
  preference: readStoredPreference(),
  resolved: resolveTheme(readStoredPreference(), systemPrefersDark()),
};
const listeners = new Set<() => void>();

function apply(next: ThemeState): void {
  state = next;
  document.documentElement.dataset.theme = next.resolved;
  listeners.forEach((listener) => listener());
}

function recompute(): void {
  const resolved = resolveTheme(state.preference, systemPrefersDark());
  if (resolved !== state.resolved) apply({ ...state, resolved });
}

export function getThemeState(): ThemeState {
  return state;
}

export function setThemePreference(preference: ThemePreference): void {
  try {
    localStorage.setItem(THEME_STORAGE_KEY, preference);
  } catch {
    // Non mémorisé, mais appliqué pour cette visite.
  }
  apply({ preference, resolved: resolveTheme(preference, systemPrefersDark()) });
}

export function subscribeTheme(listener: () => void): () => void {
  listeners.add(listener);

  // En mode « appareil », on suit les changements du système en direct.
  const media = typeof window.matchMedia === 'function' ? window.matchMedia(DARK_QUERY) : null;
  media?.addEventListener('change', recompute);

  return () => {
    listeners.delete(listener);
    media?.removeEventListener('change', recompute);
  };
}
