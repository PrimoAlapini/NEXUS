import { useNavigation } from 'react-router-dom';
import { t } from '@/locales';

/**
 * Fine barre en haut de l'écran pendant le chargement d'une page (route `lazy`, loader).
 * L'ancienne page reste visible en dessous : pas d'écran blanc entre deux pages.
 */
export function NavigationProgress() {
  const navigation = useNavigation();
  if (navigation.state === 'idle') return null;

  return (
    <div
      role="progressbar"
      aria-label={t('common.loading')}
      className="fixed inset-x-0 top-0 z-50 h-0.5 overflow-hidden bg-primary/20"
    >
      <div className="h-full w-1/3 animate-pulse bg-primary" />
    </div>
  );
}
