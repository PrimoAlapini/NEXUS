import { ScanLine } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Link, Outlet, useLocation } from 'react-router-dom';
import { t } from '@/locales';
import { NavigationProgress } from '@/shared/ui/NavigationProgress';
import { buttonClasses } from '@/shared/ui/styles';
import { ThemeSwitcher } from '@/shared/ui/ThemeSwitcher';
import { DemoProfileSwitcher } from '../../demo/DemoProfileSwitcher';
import { ROUTES } from '@/shared/config/routes';
import { MobileDrawer } from './MobileDrawer';
import { SidebarContent } from './SidebarContent';
import { Topbar } from './Topbar';
import type { ShellConfig } from './types';

/**
 * Coque commune aux espaces connectés (organisation et Super Admin) :
 * - ordinateur (lg et plus) : menu latéral fixe à gauche + barre du haut ;
 * - téléphone et tablette : barre du haut avec ☰ qui ouvre le menu en tiroir.
 */
export function Shell({ config }: { config: ShellConfig }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const closeMenu = useCallback(() => setMenuOpen(false), []);
  const { pathname } = useLocation();

  // Le tiroir se referme dès qu'on change de page.
  useEffect(() => closeMenu(), [pathname, closeMenu]);

  return (
    <div className="min-h-dvh bg-background lg:grid lg:grid-cols-[17rem_minmax(0,1fr)]">
      <NavigationProgress />

      <aside className="sticky top-0 hidden h-dvh overflow-y-auto border-r border-border bg-sidebar lg:block">
        <SidebarContent config={config} />
      </aside>

      <MobileDrawer open={menuOpen} onClose={closeMenu}>
        <SidebarContent
          config={config}
          footer={
            // Sur téléphone, ces réglages de la barre du haut passent dans le menu.
            <div className="space-y-3 pb-3">
              <DemoProfileSwitcher />
              <ThemeSwitcher compact className="flex-nowrap" />
              <Link
                to={ROUTES.verification}
                className={buttonClasses({ variant: 'secondary', size: 'sm' }, 'w-full')}
              >
                <ScanLine className="size-4" aria-hidden />
                {t('nav.verify')}
              </Link>
            </div>
          }
        />
      </MobileDrawer>

      <div className="flex min-w-0 flex-col">
        <Topbar config={config} onOpenMenu={() => setMenuOpen(true)} />
        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 md:px-8 md:py-10">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
