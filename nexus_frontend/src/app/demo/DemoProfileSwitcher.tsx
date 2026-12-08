import { useNavigate } from 'react-router-dom';
import { t } from '@/locales';
import { ROLES, type Role } from '@/shared/domain';
import { cn } from '@/shared/lib/cn';
import { Select } from '@/shared/ui/Select';
import { ROUTES } from '@/shared/config/routes';
import { setDemoProfile, useDemoProfile } from '@/shared/demo';

/**
 * Liste « Profil de démo » (temporaire) : change de profil et ouvre l'accueil de son espace.
 * Disparaîtra avec la vraie connexion.
 */
export function DemoProfileSwitcher({ className }: { className?: string }) {
  const { profile } = useDemoProfile();
  const navigate = useNavigate();

  function handleChange(next: Role) {
    setDemoProfile(next);
    navigate(next === 'super_admin' ? ROUTES.adminOrganisations : ROUTES.app);
  }

  return (
    <label className={cn('block', className)} title={t('demo.hint')}>
      <span className="sr-only">{t('demo.label')}</span>
      <Select
        value={profile}
        onChange={(event) => handleChange(event.target.value as Role)}
        className="h-9 border-dashed border-primary/50 text-sm md:text-sm"
      >
        {ROLES.map((role) => (
          <option key={role} value={role}>
            {t('demo.label')} : {t(`roles.${role}`)}
          </option>
        ))}
      </Select>
    </label>
  );
}
