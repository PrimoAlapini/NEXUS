import { ArrowRight, Building2, FileStack, Inbox, Layers, Rocket } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useActiveTemplates, useDocuments } from '@/features/documents';
import { useSubmissions } from '@/features/supervision';
import { t } from '@/locales';
import { ROUTES } from '@/shared/config/routes';
import { useCurrentOrganisation, useCurrentUser } from '@/shared/session';
import { isOrgAdmin } from '@/shared/domain';
import { Alert } from '@/shared/ui/Alert';
import { buttonClasses } from '@/shared/ui/styles';
import { HomeHero } from '../components/HomeHero';
import { QuickActions } from '../components/QuickActions';
import { RecentDocuments } from '../components/RecentDocuments';

/** Nombre de documents affichés dans « Documents récents ». */
const RECENT_LIMIT = 4;

/** Accueil de l'organisation (maquettes 03 et 04), adapté aux rôles du profil. */
export function HomePage() {
  const user = useCurrentUser();
  const organisation = useCurrentOrganisation();
  const setup = !organisation.onboardingCompleted;
  const mine = useDocuments();
  const templates = useActiveTemplates();
  const documents = (mine.data ?? []).slice(0, RECENT_LIMIT);
  const draftCount = (mine.data ?? []).filter((document) => document.status === 'draft').length;
  const secretariat = !setup && isOrgAdmin(user.roles);
  const toValidate = useSubmissions(secretariat).data?.length ?? 0;

  return (
    <div className="space-y-8">
      <div className="space-y-4">
        <HomeHero
          firstName={user.firstName}
          organisationName={organisation.name}
          mandateName={user.mandate?.name}
        />
        <ul className="flex flex-wrap gap-x-6 gap-y-2 text-sm text-muted">
          <li className="flex items-center gap-2">
            <Building2 className="size-4 text-primary-text" aria-hidden />
            {t('home.activeSpace')}
            <strong className="font-bold text-foreground">{organisation.code}</strong>
          </li>
          <li className="flex items-center gap-2">
            <Layers className="size-4 text-primary-text" aria-hidden />
            {t('home.templates', { count: templates.data?.length ?? 0 })}
          </li>
          <li className="flex items-center gap-2">
            <FileStack className="size-4 text-primary-text" aria-hidden />
            {t('home.drafts', { count: draftCount })}
          </li>
        </ul>
      </div>

      {/* Onboarding non terminé : le SG le reprend, les autres attendent. */}
      {setup && isOrgAdmin(user.roles) && (
        <section className="flex flex-col gap-4 rounded-2xl border border-primary/40 bg-primary-soft p-5 sm:flex-row sm:items-center">
          <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-primary/15 text-primary-text">
            <Rocket className="size-5" aria-hidden />
          </span>
          <div className="flex-1">
            <p className="font-semibold">{t('home.setupTitle')}</p>
            <p className="text-sm text-muted">{t('home.setupHint')}</p>
          </div>
          <Link to={ROUTES.onboarding} className={buttonClasses()}>
            {t('home.setupAction')}
            <ArrowRight className="size-4" aria-hidden />
          </Link>
        </section>
      )}
      {setup && !isOrgAdmin(user.roles) && (
        <Alert title={t('home.preparingTitle')}>{t('home.preparingHint')}</Alert>
      )}

      {secretariat && (
        <section className="flex flex-col gap-4 rounded-2xl border border-warning/40 bg-warning/10 p-5 sm:flex-row sm:items-center">
          <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-warning/15 text-warning">
            <Inbox className="size-5" aria-hidden />
          </span>
          <div className="flex-1">
            <p className="font-semibold">
              {toValidate === 0
                ? t('home.toValidateNone')
                : t('home.toValidateTitle', { count: toValidate })}
            </p>
            <p className="text-sm text-muted">
              {toValidate === 0 ? t('home.toValidateNoneHint') : t('home.toValidateHint')}
            </p>
          </div>
          <Link to={ROUTES.toValidate} className={buttonClasses({ variant: 'secondary' })}>
            {t('home.toValidateAction')}
            <ArrowRight className="size-4" aria-hidden />
          </Link>
        </section>
      )}

      {!setup && <QuickActions roles={user.roles} />}
      <RecentDocuments documents={documents} loading={mine.isPending} />
    </div>
  );
}
