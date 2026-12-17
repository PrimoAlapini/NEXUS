import { ArrowRight, Building2, FileStack, Inbox, Layers, Rocket } from 'lucide-react';
import { Link } from 'react-router-dom';
import { DEMO_DOCUMENTS } from '@/features/documents';
import { t } from '@/locales';
import { ROUTES } from '@/shared/config/routes';
import { useCurrentOrganisation, useCurrentUser } from '@/shared/session';
import { canCreateDocument, isOrgAdmin } from '@/shared/domain';
import { useDemoState } from '@/shared/hooks/useDemoState';
import { Alert } from '@/shared/ui/Alert';
import { DemoStateBar } from '@/shared/ui/DemoStateBar';
import { buttonClasses } from '@/shared/ui/styles';
import { HomeHero } from '../components/HomeHero';
import { QuickActions } from '../components/QuickActions';
import { RecentDocuments } from '../components/RecentDocuments';
import { DEMO_TEMPLATE_COUNT, DEMO_TO_VALIDATE_COUNT, RECENT_LIMIT } from '../demo';

// `setup` : l'onboarding n'est pas terminé (organisations.onboarding_completed_at est null).
const STATES = ['withData', 'empty', 'setup'] as const;

/** Accueil de l'organisation (maquettes 03 et 04), adapté aux rôles du profil. */
export function HomePage() {
  const user = useCurrentUser();
  const organisation = useCurrentOrganisation();
  // Les documents sont encore de la démo ; l'état de la configuration, lui, est réel.
  const [state, setState] = useDemoState(
    STATES,
    organisation.onboardingCompleted ? 'withData' : 'setup',
  );

  // Démo : on ne montre que les documents des types que le profil peut créer.
  const documents =
    state !== 'withData'
      ? []
      : DEMO_DOCUMENTS.filter((document) => canCreateDocument(user.roles, document.type)).slice(
          0,
          RECENT_LIMIT,
        );
  const draftCount = documents.filter((document) => document.status === 'draft').length;

  return (
    <div className="space-y-8">
      <DemoStateBar
        value={state}
        onChange={setState}
        options={[
          { value: 'withData', label: t('demo.state.withData') },
          { value: 'empty', label: t('demo.state.empty') },
          { value: 'setup', label: t('demo.state.setup') },
        ]}
      />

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
            {t('home.templates', { count: DEMO_TEMPLATE_COUNT })}
          </li>
          <li className="flex items-center gap-2">
            <FileStack className="size-4 text-primary-text" aria-hidden />
            {t('home.drafts', { count: draftCount })}
          </li>
        </ul>
      </div>

      {/* Onboarding non terminé : le SG le reprend, les autres attendent. */}
      {state === 'setup' && isOrgAdmin(user.roles) && (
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
      {state === 'setup' && !isOrgAdmin(user.roles) && (
        <Alert title={t('home.preparingTitle')}>{t('home.preparingHint')}</Alert>
      )}

      {state !== 'setup' && isOrgAdmin(user.roles) && (
        <section className="flex flex-col gap-4 rounded-2xl border border-warning/40 bg-warning/10 p-5 sm:flex-row sm:items-center">
          <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-warning/15 text-warning">
            <Inbox className="size-5" aria-hidden />
          </span>
          <div className="flex-1">
            <p className="font-semibold">
              {t('home.toValidateTitle', { count: DEMO_TO_VALIDATE_COUNT })}
            </p>
            <p className="text-sm text-muted">{t('home.toValidateHint')}</p>
          </div>
          <Link to={ROUTES.toValidate} className={buttonClasses({ variant: 'secondary' })}>
            {t('home.toValidateAction')}
            <ArrowRight className="size-4" aria-hidden />
          </Link>
        </section>
      )}

      {state !== 'setup' && <QuickActions roles={user.roles} />}
      <RecentDocuments documents={documents} />
    </div>
  );
}
