import type { UIMatch } from 'react-router-dom';
import type { LocaleKey } from '@/locales';

/** Informations attachées à une route (`handle`), lues par les layouts. */
export interface RouteHandle {
  /** Titre de la page, affiché dans le fil d'Ariane. */
  titleKey?: LocaleKey;
}

/** Titre de la page la plus profonde qui en déclare un. */
export function currentTitleKey(matches: UIMatch[]): LocaleKey | undefined {
  for (let i = matches.length - 1; i >= 0; i -= 1) {
    const handle = matches[i]?.handle as RouteHandle | undefined;
    if (handle?.titleKey) return handle.titleKey;
  }
  return undefined;
}
