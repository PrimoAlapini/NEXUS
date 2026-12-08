import { ArrowLeft, Compass, ScanLine } from 'lucide-react';
import { Link } from 'react-router-dom';
import { t } from '@/locales';
import { ROUTES } from '@/shared/config/routes';
import { Card } from '@/shared/ui/Card';
import { buttonClasses } from '@/shared/ui/styles';

/** Toute adresse inconnue. */
export function NotFoundPage() {
  return (
    <Card className="space-y-6 text-center md:p-12">
      <span className="mx-auto grid size-14 place-items-center rounded-2xl bg-primary-soft text-primary">
        <Compass className="size-7" aria-hidden />
      </span>
      <div className="space-y-2">
        <p className="text-xs font-bold tracking-[0.2em] text-primary-text uppercase">
          {t('errors.notFound.code')}
        </p>
        <h1 className="text-4xl font-semibold">{t('errors.notFound.title')}</h1>
        <p className="text-muted">{t('errors.notFound.description')}</p>
      </div>
      <div className="flex flex-col justify-center gap-3 sm:flex-row">
        <Link to={ROUTES.home} className={buttonClasses({ size: 'lg' })}>
          <ArrowLeft className="size-4" aria-hidden />
          {t('errors.backHome')}
        </Link>
        <Link
          to={ROUTES.verification}
          className={buttonClasses({ variant: 'secondary', size: 'lg' })}
        >
          <ScanLine className="size-4" aria-hidden />
          {t('nav.verify')}
        </Link>
      </div>
    </Card>
  );
}
