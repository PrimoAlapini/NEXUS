import { Check, CheckCircle2, Network } from 'lucide-react';
import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { t } from '@/locales';
import { errorMessage, toApiError } from '@/shared/api';
import { ROUTES } from '@/shared/config/routes';
import { useCurrentOrganisation } from '@/shared/session';
import { Alert } from '@/shared/ui/Alert';
import { Card } from '@/shared/ui/Card';
import { Eyebrow } from '@/shared/ui/Eyebrow';
import { PageHeader } from '@/shared/ui/PageHeader';
import { SecretariatOnly } from '@/shared/ui/SecretariatOnly';
import { buttonClasses } from '@/shared/ui/styles';
import { useCompleteOnboarding, useInviteMembers, useOnboarding } from '../api';
import { OnboardingStepper } from '../components/OnboardingStepper';
import {
  CommissionsStep,
  IdentityStep,
  MandateStep,
  MembersStep,
  TemplatesStep,
} from '../components/OnboardingSteps';
import { QueryState } from '@/shared/ui/QueryState';
import type { OnboardingState } from '../types';

const STEPS = ['identite', 'mandat', 'commissions', 'gabarits', 'membres'] as const;
type Step = (typeof STEPS)[number];

/** Écran final, après la dernière étape. */
const DONE = 'termine';

/**
 * Onboarding : la configuration de départ de l'organisation, faite par son SG juste après
 * l'activation de son compte. Chaque étape est enregistrée en passant à la suivante.
 * L'étape est dans l'adresse (?etape=…) : le bouton « retour » du navigateur fonctionne.
 */
export function OnboardingPage() {
  return (
    <SecretariatOnly>
      <QueryState query={useOnboarding()}>{(state) => <Onboarding state={state} />}</QueryState>
    </SecretariatOnly>
  );
}

function Onboarding({ state }: { state: OnboardingState }) {
  const organisation = useCurrentOrganisation();
  const [params, setParams] = useSearchParams();
  const raw = params.get('etape');
  // Sans étape dans l'adresse : là où le SG s'était arrêté (ou l'écran final si c'est fini).
  const fallback = state.completed ? DONE : state.step;
  const current = raw === DONE || STEPS.includes(raw as Step) ? raw : fallback;
  const index = STEPS.indexOf(current as Step);

  const [emails, setEmails] = useState<string[]>([]);
  const [invitedCount, setInvitedCount] = useState(0);
  const invite = useInviteMembers();
  const complete = useCompleteOnboarding();

  function goTo(next: Step | typeof DONE) {
    setParams({ etape: next });
    window.scrollTo({ top: 0 });
  }
  const next = () => goTo(STEPS[index + 1] ?? DONE);
  const back = index > 0 ? () => goTo(STEPS[index - 1] ?? 'identite') : undefined;

  async function finish() {
    try {
      if (emails.length > 0) {
        await invite.mutateAsync(emails);
        setInvitedCount((count) => count + emails.length);
        setEmails([]);
      }
      await complete.mutateAsync();
      goTo(DONE);
    } catch {
      // Les erreurs s'affichent sous l'étape (invite.error, complete.error).
    }
  }

  // Erreurs d'invitation par adresse : l'API indique la position (emails.2).
  const inviteErrors: Record<string, string> = {};
  if (invite.error) {
    for (const [path, messages] of Object.entries(toApiError(invite.error).fieldErrors)) {
      const email = emails[Number(path.split('.')[1])];
      if (email && messages[0]) inviteErrors[email] = messages[0];
    }
  }
  const finishError =
    complete.error ??
    (invite.error && Object.keys(inviteErrors).length === 0 ? invite.error : null);

  if (current === DONE) {
    return (
      <Card className="mx-auto max-w-2xl space-y-6 text-center">
        <span className="mx-auto grid size-12 place-items-center rounded-xl bg-primary-soft text-primary">
          <CheckCircle2 className="size-6" aria-hidden />
        </span>
        <div className="space-y-2" role="status">
          <h1 className="text-3xl font-semibold">{t('onboarding.done.title')}</h1>
          <p className="text-muted">
            {t('onboarding.done.description', { organisation: organisation.name })}
          </p>
        </div>
        <ul className="grid gap-3 text-left sm:grid-cols-3">
          {[
            t('onboarding.done.commissions', { count: state.commissions }),
            t('onboarding.done.templates', { count: state.templates }),
            t('onboarding.done.invitations', { count: Math.max(state.members, invitedCount) }),
          ].map((line) => (
            <li
              key={line}
              className="flex items-center gap-2 rounded-xl border border-border bg-surface-raised p-3 text-sm"
            >
              <Check className="size-4 shrink-0 text-primary-text" aria-hidden />
              {line}
            </li>
          ))}
        </ul>
        <p className="text-sm text-muted">{t('onboarding.done.next')}</p>
        <div className="flex flex-col justify-center gap-2 sm:flex-row">
          <Link to={ROUTES.assignments} className={buttonClasses()}>
            <Network className="size-4" aria-hidden />
            {t('onboarding.done.assignments')}
          </Link>
          <Link to={ROUTES.app} className={buttonClasses({ variant: 'secondary' })}>
            {t('onboarding.done.home')}
          </Link>
        </div>
      </Card>
    );
  }

  const steps = STEPS.map((key) => ({
    key,
    title: t(`onboarding.steps.${key}.title`),
    description: t(`onboarding.steps.${key}.description`),
  }));
  const step = steps[index];

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={<Eyebrow>{t('onboarding.eyebrow')}</Eyebrow>}
        title={t('onboarding.title', { organisation: organisation.name })}
        description={t('onboarding.description')}
      />

      <div className="grid grid-cols-1 items-start gap-6 md:grid-cols-[16rem_minmax(0,1fr)]">
        <OnboardingStepper
          steps={steps}
          current={index}
          onSelect={(target) => {
            const targetStep = STEPS[target];
            if (targetStep) goTo(targetStep);
          }}
        />

        <Card className="space-y-6">
          {step && (
            <div className="space-y-1">
              <h2 className="text-2xl font-semibold">{step.title}</h2>
              <p className="text-sm text-muted">{step.description}</p>
            </div>
          )}

          {current === 'identite' && <IdentityStep onNext={next} />}
          {current === 'mandat' && <MandateStep onNext={next} onBack={back} />}
          {current === 'commissions' && <CommissionsStep onNext={next} onBack={back} />}
          {current === 'gabarits' && <TemplatesStep onNext={next} onBack={back} />}
          {current === 'membres' && (
            <>
              {finishError && <Alert tone="danger">{errorMessage(finishError)}</Alert>}
              <MembersStep
                emails={emails}
                onChange={(nextEmails) => {
                  invite.reset();
                  complete.reset();
                  setEmails(nextEmails);
                }}
                onFinish={() => void finish()}
                onBack={back}
                finishing={invite.isPending || complete.isPending}
                errors={inviteErrors}
              />
            </>
          )}
        </Card>
      </div>
    </div>
  );
}
