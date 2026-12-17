import { Plus } from 'lucide-react';
import { Navigate } from 'react-router-dom';
import { t } from '@/locales';
import { isSuperAdmin } from '@/shared/domain';
import { LogoMark } from '@/shared/ui/Logo';
import { useCurrentUser } from '@/shared/session';
import { ROUTES } from '@/shared/config/routes';
import { ORG_NAVIGATION, visibleSections } from './navigation';
import { Shell } from './shell/Shell';

/** Espace d'une organisation (SG, officier, DP, membre). Menu adapté au rôle. */
export function AppShell() {
  const user = useCurrentUser();

  // Le Super Admin n'appartient à aucune organisation : il a son propre espace.
  if (isSuperAdmin(user.roles)) return <Navigate to={ROUTES.adminOrganisations} replace />;

  return (
    <Shell
      config={{
        homePath: ROUTES.app,
        profilePath: ROUTES.profile,
        sections: visibleSections(ORG_NAVIGATION, user.roles),
        context: {
          name: user.organisation?.name ?? '',
          hint: user.mandate
            ? t('layout.currentMandate', { year: user.mandate.name })
            : t('layout.noMandate'),
          icon: <LogoMark className="size-5" />,
        },
        primaryAction: { to: ROUTES.newDocument, labelKey: 'nav.newDocument', icon: Plus },
        user,
      }}
    />
  );
}
