import { Plus, ShieldCheck } from 'lucide-react';
import { Navigate } from 'react-router-dom';
import { t } from '@/locales';
import { isSuperAdmin } from '@/shared/domain';
import { useDemoProfile } from '@/shared/demo';
import { ROUTES } from '@/shared/config/routes';
import { ADMIN_NAVIGATION, visibleSections } from './navigation';
import { Shell } from './shell/Shell';

/** Espace du Super Admin NEXUS : gestion des organisations, hors de toute organisation. */
export function AdminShell() {
  const { user } = useDemoProfile();

  // Un profil d'organisation n'a rien à faire ici : retour à son espace.
  if (!isSuperAdmin(user.roles)) return <Navigate to={ROUTES.app} replace />;

  return (
    <Shell
      config={{
        homePath: ROUTES.adminOrganisations,
        profilePath: ROUTES.adminProfile,
        sections: visibleSections(ADMIN_NAVIGATION, user.roles),
        context: {
          name: t('layout.adminContext'),
          hint: t('layout.adminContextHint'),
          icon: <ShieldCheck className="size-5" aria-hidden />,
        },
        primaryAction: {
          to: ROUTES.adminNewOrganisation,
          labelKey: 'nav.newOrganisation',
          icon: Plus,
        },
        user,
      }}
    />
  );
}
