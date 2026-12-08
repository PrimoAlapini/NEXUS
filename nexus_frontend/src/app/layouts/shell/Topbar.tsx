import { ChevronRight, Menu, ScanLine } from 'lucide-react';
import { Link, useMatches } from 'react-router-dom';
import { t } from '@/locales';
import { Avatar } from '@/shared/ui/Avatar';
import { buttonClasses } from '@/shared/ui/styles';
import { ThemeSwitcher } from '@/shared/ui/ThemeSwitcher';
import { fullName } from '@/shared/demo';
import { DemoProfileSwitcher } from '../../demo/DemoProfileSwitcher';
import { currentTitleKey } from '../../router/handle';
import { ROUTES } from '@/shared/config/routes';
import type { ShellConfig } from './types';

interface TopbarProps {
  config: ShellConfig;
  onOpenMenu: () => void;
}

/**
 * Barre du haut (maquette 03) :
 * - téléphone : ☰, nom de l'espace, avatar ;
 * - ordinateur : fil d'Ariane, profil de démo, « Vérifier un document », mode, avatar.
 */
export function Topbar({ config, onOpenMenu }: TopbarProps) {
  const titleKey = currentTitleKey(useMatches());
  const userName = fullName(config.user);

  return (
    <header className="sticky top-0 z-30 border-b border-border bg-background/85 backdrop-blur">
      <div className="flex h-16 items-center gap-3 px-4 md:px-8">
        <button
          type="button"
          onClick={onOpenMenu}
          aria-label={t('layout.openMenu')}
          className="-ml-2 grid size-10 place-items-center rounded-lg text-foreground hover:bg-surface-raised lg:hidden"
        >
          <Menu className="size-5" aria-hidden />
        </button>

        <nav
          aria-label={t('layout.breadcrumb')}
          className="flex min-w-0 items-center gap-2 text-sm"
        >
          <span className="grid size-7 shrink-0 place-items-center rounded-md bg-primary-soft text-primary">
            {config.context.icon}
          </span>
          <span className="truncate font-semibold">{config.context.name}</span>
          {titleKey && (
            <>
              <ChevronRight className="hidden size-4 shrink-0 text-muted sm:block" aria-hidden />
              <span className="hidden truncate text-muted sm:block">{t(titleKey)}</span>
            </>
          )}
        </nav>

        <div className="ml-auto flex items-center gap-2">
          <DemoProfileSwitcher className="hidden w-64 xl:block" />
          <Link
            to={ROUTES.verification}
            className={buttonClasses({ variant: 'secondary', size: 'sm' }, 'hidden md:inline-flex')}
          >
            <ScanLine className="size-4" aria-hidden />
            <span className="hidden lg:inline">{t('nav.verify')}</span>
          </Link>
          <ThemeSwitcher compact className="hidden flex-nowrap gap-1 md:flex" />
          <Link
            to={config.profilePath}
            title={userName}
            className="rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          >
            <Avatar name={userName} size="sm" />
          </Link>
        </div>
      </div>
    </header>
  );
}
