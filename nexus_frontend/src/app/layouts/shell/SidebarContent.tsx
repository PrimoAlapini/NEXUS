import { LogOut, UserRound } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link, NavLink } from 'react-router-dom';
import { t } from '@/locales';
import { cn } from '@/shared/lib/cn';
import { Logo } from '@/shared/ui/Logo';
import { buttonClasses } from '@/shared/ui/styles';
import { ROUTES } from '@/shared/config/routes';
import type { ShellConfig } from './types';

const linkBase =
  'flex h-10 items-center gap-3 rounded-lg border px-3 text-sm font-medium transition focus-visible:outline-2 focus-visible:outline-ring';

function navLinkClasses({ isActive }: { isActive: boolean }) {
  return cn(
    linkBase,
    isActive
      ? 'border-primary/30 bg-primary-soft text-foreground'
      : 'border-transparent text-muted hover:bg-surface-raised hover:text-foreground',
  );
}

interface SidebarContentProps {
  config: ShellConfig;
  /** Contenu ajouté en bas (mobile : profil de démo et mode d'affichage). */
  footer?: ReactNode;
}

/** Contenu du menu latéral : identique sur ordinateur (colonne fixe) et mobile (tiroir). */
export function SidebarContent({ config, footer }: SidebarContentProps) {
  const { homePath, profilePath, sections, context, primaryAction } = config;
  const ActionIcon = primaryAction.icon;

  return (
    <div className="flex min-h-full flex-col gap-5 p-4">
      <Link
        to={homePath}
        className="self-start rounded-md px-2 pt-2 focus-visible:outline-2 focus-visible:outline-ring"
      >
        <Logo />
      </Link>

      <div className="flex items-center gap-3 rounded-xl border border-border bg-surface p-2.5">
        <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-primary-soft text-primary">
          {context.icon}
        </span>
        <span className="min-w-0">
          <span className="block truncate text-sm font-semibold">{context.name}</span>
          <span className="block truncate text-xs text-muted">{context.hint}</span>
        </span>
      </div>

      <Link to={primaryAction.to} className={buttonClasses({}, 'w-full justify-start')}>
        <ActionIcon className="size-4" aria-hidden />
        {t(primaryAction.labelKey)}
      </Link>

      <nav aria-label={t('layout.mainNavigation')} className="space-y-5">
        {sections.map((section) => (
          <div key={section.titleKey} className="space-y-1">
            <p className="px-3 pb-1 text-[0.7rem] font-bold tracking-[0.18em] text-muted uppercase">
              {t(section.titleKey)}
            </p>
            {section.items.map(({ to, labelKey, icon: Icon, end }) => (
              <NavLink key={to} to={to} end={end} className={navLinkClasses}>
                <Icon className="size-4.5 shrink-0" aria-hidden />
                {t(labelKey)}
              </NavLink>
            ))}
          </div>
        ))}
      </nav>

      <div className="mt-auto space-y-1 border-t border-border pt-4">
        {footer}
        <NavLink to={profilePath} className={navLinkClasses}>
          <UserRound className="size-4.5 shrink-0" aria-hidden />
          {t('nav.profile')}
        </NavLink>
        {/* Démo : retour à la page de connexion. La vraie déconnexion viendra avec l'authentification. */}
        <Link
          to={ROUTES.login}
          className={cn(
            linkBase,
            'border-transparent text-muted hover:bg-surface-raised hover:text-foreground',
          )}
        >
          <LogOut className="size-4.5 shrink-0" aria-hidden />
          {t('nav.logout')}
        </Link>
      </div>
    </div>
  );
}
