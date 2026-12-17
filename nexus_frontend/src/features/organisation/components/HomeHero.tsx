import { ArrowRight, CalendarDays } from 'lucide-react';
import { Link } from 'react-router-dom';
import { t } from '@/locales';
import { ROUTES } from '@/shared/config/routes';
import { formatDate } from '@/shared/lib/format';
import { LogoMark } from '@/shared/ui/Logo';
import { buttonClasses } from '@/shared/ui/styles';

interface HomeHeroProps {
  firstName: string;
  organisationName: string;
  /** Nom du mandat actif, s'il y en a un. */
  mandateName: string | undefined;
}

/** Bandeau d'accueil (maquette 03) : salutation, organisation, date, bouton principal. */
export function HomeHero({ firstName, organisationName, mandateName }: HomeHeroProps) {
  return (
    <section className="relative overflow-hidden rounded-2xl border border-primary/40 bg-gradient-to-br from-primary-soft via-surface to-surface p-6 md:p-8">
      <div className="pointer-events-none absolute inset-0 nx-grid [mask-image:linear-gradient(to_left,black,transparent_70%)] opacity-50" />

      {/* Étoile entourée de cercles (ordinateur) */}
      <div className="pointer-events-none absolute top-1/2 right-16 hidden -translate-y-1/2 md:block">
        <div className="relative grid size-80 place-items-center">
          <span className="absolute inset-0 rounded-full border border-primary/15" />
          <span className="absolute inset-10 rounded-full border border-primary/20" />
          <LogoMark strokeWidth={2.6} className="size-40 text-primary/70" />
        </div>
      </div>

      <span className="absolute top-5 right-5 inline-flex items-center gap-1.5 rounded-lg border border-border bg-surface/80 px-2.5 py-1 text-xs font-semibold">
        <CalendarDays className="size-3.5" aria-hidden />
        {mandateName ? t('layout.currentMandate', { year: mandateName }) : t('layout.noMandate')}
      </span>

      <div className="relative space-y-5">
        <p className="flex items-center gap-2 text-xs font-bold tracking-[0.2em] text-primary-text uppercase">
          <span className="size-1.5 rounded-full bg-primary" aria-hidden />
          {t('home.eyebrow')}
        </p>
        <h1 className="text-5xl font-semibold tracking-tight md:text-6xl">
          {t('home.greeting', { name: firstName })}
        </h1>
        <p className="flex flex-wrap items-center gap-2 text-sm">
          <span className="grid size-6 place-items-center rounded-md bg-primary-soft text-primary">
            <LogoMark className="size-4" />
          </span>
          {organisationName}
          <span className="text-muted" aria-hidden>
            ·
          </span>
          <span className="text-muted">{formatDate(new Date())}</span>
        </p>
        <Link to={ROUTES.newDocument} className={buttonClasses({ size: 'lg' })}>
          {t('nav.newDocument')}
          <ArrowRight className="size-4" aria-hidden />
        </Link>
      </div>
    </section>
  );
}
