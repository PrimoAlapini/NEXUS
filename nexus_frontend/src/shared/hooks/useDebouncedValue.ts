import { useEffect, useState } from 'react';

/** Retarde une valeur : utile pour la sauvegarde automatique du brouillon. */
export function useDebouncedValue<T>(value: T, delayMs = 800): T {
  const [debounced, setDebounced] = useState(value);

  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delayMs);
    return () => clearTimeout(timer);
  }, [value, delayMs]);

  return debounced;
}
