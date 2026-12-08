import { useSearchParams } from 'react-router-dom';

const PARAM = 'etat';

/**
 * ÉTAT DE DÉMO (temporaire) : l'état affiché d'une page est lu dans l'adresse (?etat=…).
 * Permet de voir chaque état (erreur, succès, lien expiré…) sans logique ni backend,
 * et de partager un lien vers un état précis. Disparaîtra avec la vraie logique.
 */
export function useDemoState<T extends string>(
  values: readonly T[],
  fallback: T,
): [T, (next: T) => void] {
  const [params, setParams] = useSearchParams();
  const raw = params.get(PARAM);
  const current = values.includes(raw as T) ? (raw as T) : fallback;

  function setState(next: T) {
    setParams(
      (previous) => {
        const updated = new URLSearchParams(previous);
        if (next === fallback) updated.delete(PARAM);
        else updated.set(PARAM, next);
        return updated;
      },
      { replace: true },
    );
  }

  return [current, setState];
}
