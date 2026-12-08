import { Plus } from 'lucide-react';
import { Navigate } from 'react-router-dom';
import { t } from '@/locales';
import { isSuperAdmin } from '@/shared/domain';
import { LogoMark } from '@/shared/ui/Logo';
import { DEMO_MANDATE_YEAR, DEMO_ORGANISATION, useDemoProfile } from '@/shared/demo';
import { ROUTES } from '@/shared/config/routes';
import { ORG_NAVIGATION, visibleSections } from './navigation';
import { Shell } from './shell/Shell';

/** Espace d'une organisation (SG, officier, DP, membre). Menu adapté au rôle. */
export function AppShell() {
  const { user } = useDemoProfile();

  // Le Super Admin n'appartient à aucune organisation : il a son propre espace.
  if (isSuperAdmin(user.roles)) return <Navigate to={ROUTES.adminOrganisations} replace />;

  return (
    <Shell
      config={{
        homePath: ROUTES.app,
        profilePath: ROUTES.profile,
        sections: visibleSections(ORG_NAVIGATION, user.roles),
        context: {
          name: user.organisation?.name ?? DEMO_ORGANISATION.name,
          hint: t('layout.currentMandate', { year: DEMO_MANDATE_YEAR }),
          icon: <LogoMark className="size-5" />,
        },
        primaryAction: { to: ROUTES.newDocument, labelKey: 'nav.newDocument', icon: Plus },
        user,
      }}
    />
  );
}
