import { ArrowLeft, Rocket } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { t } from '@/locales';
import { ROUTES } from '@/shared/config/routes';
import { isOrgAdmin } from '@/shared/domain';
import { useCurrentOrganisation, useCurrentUser } from '@/shared/session';
import { EmptyState } from '@/shared/ui/EmptyState';
import { buttonClasses } from '@/shared/ui/styles';

/**
 * Pas de création de document tant que le SG n'a pas terminé la configuration de départ.
 * L'API refusera aussi la création (lot 5) : ici, on évite un formulaire inutilisable.
 */
export function OnboardingGate({ children }: { children: ReactNode }) {
  const organisation = useCurrentOrganisation();
  const user = useCurrentUser();

  if (organisation.onboardingCompleted) return children;

  const secretariat = isOrgAdmin(user.roles);
  return (
    <EmptyState
      icon={Rocket}
      title={t(secretariat ? 'home.setupTitle' : 'home.preparingTitle')}
      description={t(secretariat ? 'home.setupHint' : 'home.preparingHint')}
      action={
        secretariat ? (
          <Link to={ROUTES.onboarding} className={buttonClasses()}>
            {t('home.setupAction')}
          </Link>
        ) : (
          <Link to={ROUTES.app} className={buttonClasses({ variant: 'secondary' })}>
            <ArrowLeft className="size-4" aria-hidden />
            {t('nav.home')}
          </Link>
        )
      }
    />
  );
}
