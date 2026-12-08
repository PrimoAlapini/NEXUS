import { useSyncExternalStore } from 'react';
import { getThemeState, setThemePreference, subscribeTheme, type ThemeState } from './theme';

/** Mode d'affichage courant et fonction pour le changer. */
export function useTheme(): ThemeState & { setPreference: typeof setThemePreference } {
  const state = useSyncExternalStore(subscribeTheme, getThemeState);
  return { ...state, setPreference: setThemePreference };
}
