import { LayoutGrid, ShieldCheck } from 'lucide-react';
import { Link, Outlet } from 'react-router-dom';
import { t } from '@/locales';
import { Logo, LogoMark } from '@/shared/ui/Logo';
import { NavigationProgress } from '@/shared/ui/NavigationProgress';
import { ThemeSwitcher } from '@/shared/ui/ThemeSwitcher';
import { ROUTES } from '@/shared/config/routes';

/**
 * Écran d'entrée (maquette 01 et 32) : connexion, activation, mot de passe.
 * - ordinateur : panneau décoratif à gauche, formulaire à droite ;
 * - téléphone : logo puis formulaire, sans le panneau.
 */
export function AuthLayout() {
  return (
    <div className="min-h-dvh bg-background lg:grid lg:grid-cols-2">
      <NavigationProgress />

      {/* Panneau décoratif (ordinateur uniquement) */}
      <aside className="relative hidden overflow-hidden border-r border-border bg-sidebar lg:flex lg:flex-col lg:justify-between lg:p-14">
        <div className="pointer-events-none absolute inset-0 nx-grid [mask-image:radial-gradient(ellipse_at_40%_40%,black,transparent_75%)] opacity-40" />
        <div className="pointer-events-none absolute -top-24 -left-24 size-[36rem] rounded-full bg-primary/10 blur-3xl" />

        <Link
          to={ROUTES.login}
          className="relative self-start rounded-md focus-visible:outline-2 focus-visible:outline-ring"
        >
          <Logo />
        </Link>

        {/* Étoile entourée de cercles */}
        <div className="pointer-events-none absolute top-[38%] left-[48%] -translate-x-1/2 -translate-y-1/2">
          <div className="relative grid size-[28rem] place-items-center">
            <span className="absolute inset-0 rounded-full border border-primary/15" />
            <span className="absolute inset-12 rounded-full border border-primary/20" />
            <span className="absolute inset-24 rounded-full border border-primary/25" />
            <LogoMark
              strokeWidth={2.6}
              className="size-52 text-primary/80 drop-shadow-[0_0_40px_var(--nx-primary)]"
            />
          </div>
        </div>

        <div className="relative space-y-8">
          <div className="space-y-5">
            <span className="inline-flex items-center gap-2 rounded-full border border-border bg-surface/70 px-3 py-1 text-xs font-semibold">
              <LayoutGrid className="size-3.5 text-primary-text" aria-hidden />
              {t('layout.authBadge')}
            </span>
            <p className="max-w-md font-display text-5xl leading-[1.05] font-semibold tracking-tight xl:text-6xl">
              {t('layout.authTagline')}
            </p>
          </div>
          <p className="flex items-center gap-2 text-sm text-muted">
            <ShieldCheck className="size-4" aria-hidden />
            {t('layout.authFooter')}
          </p>
        </div>
      </aside>

      {/* Zone du formulaire */}
      <div className="relative flex min-h-dvh flex-col px-4 py-6 md:px-8">
        <div className="flex items-center justify-between lg:justify-end">
          <Link
            to={ROUTES.login}
            className="rounded-md focus-visible:outline-2 focus-visible:outline-ring lg:hidden"
          >
            <Logo />
          </Link>
          <ThemeSwitcher compact className="flex-nowrap gap-1" />
        </div>

        <main className="flex flex-1 items-center justify-center py-10">
          <div className="w-full max-w-md">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  );
}
