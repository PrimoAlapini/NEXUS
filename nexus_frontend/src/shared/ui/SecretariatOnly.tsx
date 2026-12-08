import { ArrowLeft, Lock } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { t } from '@/locales';
import { ROUTES } from '@/shared/config/routes';
import { useDemoProfile } from '@/shared/demo';
import { isOrgAdmin } from '@/shared/domain';
import { EmptyState } from '@/shared/ui/EmptyState';
import { buttonClasses } from '@/shared/ui/styles';

/**
 * Affiche son contenu au seul SG ; les autres profils voient un message clair.
 * Phase actuelle : contrôle d'affichage. Le vrai contrôle se fera côté serveur.
 */
export function SecretariatOnly({ children }: { children: ReactNode }) {
  const { user } = useDemoProfile();

  if (isOrgAdmin(user.roles)) return children;

  return (
    <EmptyState
      icon={Lock}
      title={t('supervision.restricted.title')}
      description={t('supervision.restricted.description')}
      action={
        <Link to={ROUTES.app} className={buttonClasses({ variant: 'secondary' })}>
          <ArrowLeft className="size-4" aria-hidden />
          {t('nav.home')}
        </Link>
      }
    />
  );
}
