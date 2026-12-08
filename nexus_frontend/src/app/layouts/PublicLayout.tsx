import { LogIn } from 'lucide-react';
import { Link, Outlet } from 'react-router-dom';
import { t } from '@/locales';
import { Logo } from '@/shared/ui/Logo';
import { NavigationProgress } from '@/shared/ui/NavigationProgress';
import { buttonClasses } from '@/shared/ui/styles';
import { ThemeSwitcher } from '@/shared/ui/ThemeSwitcher';
import { ROUTES } from '@/shared/config/routes';

/** Pages publiques simples (maquette 26) : vérification d'un document, page introuvable. */
export function PublicLayout() {
  return (
    <div className="flex min-h-dvh flex-col bg-background">
      <NavigationProgress />
      <header className="border-b border-border bg-sidebar">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4 md:px-8">
          <Link
            to={ROUTES.login}
            className="rounded-md focus-visible:outline-2 focus-visible:outline-ring"
          >
            <Logo />
          </Link>
          <div className="flex items-center gap-2">
            <ThemeSwitcher compact className="flex-nowrap gap-1" />
            <Link to={ROUTES.login} className={buttonClasses({ variant: 'secondary', size: 'sm' })}>
              <LogIn className="size-4" aria-hidden />
              <span className="hidden sm:inline">{t('nav.login')}</span>
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-10 md:py-16">
        <Outlet />
      </main>
    </div>
  );
}
