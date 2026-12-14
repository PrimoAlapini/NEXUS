import { ArrowLeft, ArrowRight, Check, CheckCircle2, Network } from 'lucide-react';
import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { t } from '@/locales';
import { ROUTES } from '@/shared/config/routes';
import { DEMO_ORGANISATION, useDemoProfile } from '@/shared/demo';
import type { DocumentType } from '@/shared/domain';
import { Button } from '@/shared/ui/Button';
import { Card } from '@/shared/ui/Card';
import { Eyebrow } from '@/shared/ui/Eyebrow';
import { PageHeader } from '@/shared/ui/PageHeader';
import { SecretariatOnly } from '@/shared/ui/SecretariatOnly';
import { buttonClasses } from '@/shared/ui/styles';
import { areCommissionsValid, type DraftCommission } from '../commissions';
import { OnboardingStepper } from '../components/OnboardingStepper';
import {
  CommissionsStep,
  IdentityStep,
  MandateStep,
  MembersStep,
  TemplatesStep,
} from '../components/OnboardingSteps';

const STEPS = ['identite', 'mandat', 'commissions', 'modeles', 'membres'] as const;
type Step = (typeof STEPS)[number];

/** Écran final, après la dernière étape. */
const DONE = 'termine';

/** Étapes que l'on peut remettre à plus tard (elles restent dans Configuration et Membres). */
const SKIPPABLE: readonly Step[] = ['modeles', 'membres'];

/**
 * Onboarding : la configuration de départ de l'organisation, faite par son SG juste après
 * l'activation de son compte. Tant qu'elle n'est pas terminée, l'espace n'est pas utilisable
 * (organisations.onboarding_completed_at reste null).
 * L'étape est dans l'adresse (?etape=…) : le bouton « retour » du navigateur fonctionne.
 */
export function OnboardingPage() {
  return (
    <SecretariatOnly>
      <Onboarding />
    </SecretariatOnly>
  );
}

function Onboarding() {
  const { user } = useDemoProfile();
  const organisation = user.organisation ?? DEMO_ORGANISATION;
  const [params, setParams] = useSearchParams();
  const raw = params.get('etape');
  const index = Math.max(0, STEPS.indexOf(raw as Step));
  const step: Step = STEPS[index] ?? 'identite';

  // Ce qui est saisi reste en mémoire d'une étape à l'autre.
  const [commissions, setCommissions] = useState<DraftCommission[]>([]);
  const [templates, setTemplates] = useState<Partial<Record<DocumentType, string>>>({});
  const [emails, setEmails] = useState<string[]>([]);

  const commissionsReady = commissions.length > 0 && areCommissionsValid(commissions);
  const canContinue = step !== 'commissions' || commissionsReady;
  const isLast = index === STEPS.length - 1;
  const templateCount = Object.values(templates).filter(Boolean).length;

  function goTo(next: Step | typeof DONE) {
    setParams({ etape: next });
    window.scrollTo({ top: 0 });
  }

  function next() {
    goTo(STEPS[index + 1] ?? DONE);
  }

  const steps = STEPS.map((key) => ({
    key,
    title: t(`onboarding.steps.${key}.title`),
    description: t(`onboarding.steps.${key}.description`),
  }));

  if (raw === DONE) {
    return (
      <Card className="mx-auto max-w-2xl space-y-6 text-center">
        <span className="mx-auto grid size-12 place-items-center rounded-xl bg-primary-soft text-primary">
          <CheckCircle2 className="size-6" aria-hidden />
        </span>
        <div className="space-y-2">
          <h1 className="text-3xl font-semibold">{t('onboarding.done.title')}</h1>
          <p className="text-muted">
            {t('onboarding.done.description', { organisation: organisation.name })}
          </p>
        </div>
        <ul className="grid gap-3 text-left sm:grid-cols-3">
          {[
            t('onboarding.done.commissions', { count: commissions.length }),
            t('onboarding.done.templates', { count: templateCount }),
            t('onboarding.done.invitations', { count: emails.length }),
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

  const current = steps[index];

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={<Eyebrow>{t('onboarding.eyebrow')}</Eyebrow>}
        title={t('onboarding.title', { organisation: organisation.name })}
        description={t('onboarding.description')}
      />

      <div className="grid items-start gap-6 md:grid-cols-[16rem_minmax(0,1fr)]">
        <OnboardingStepper
          steps={steps}
          current={index}
          onSelect={(target) => {
            const targetStep = STEPS[target];
            if (targetStep) goTo(targetStep);
          }}
        />

        <Card className="space-y-6">
          {current && (
            <div className="space-y-1">
              <h2 className="text-2xl font-semibold">{current.title}</h2>
              <p className="text-sm text-muted">{current.description}</p>
            </div>
          )}

          {/* Toutes les étapes restent montées : les champs gardent leur saisie. */}
          <div hidden={step !== 'identite'}>
            <IdentityStep />
          </div>
          <div hidden={step !== 'mandat'}>
            <MandateStep />
          </div>
          <div hidden={step !== 'commissions'}>
            <CommissionsStep commissions={commissions} onChange={setCommissions} />
          </div>
          <div hidden={step !== 'modeles'}>
            <TemplatesStep
              files={templates}
              onChange={(type, fileName) =>
                setTemplates((currentFiles) => ({ ...currentFiles, [type]: fileName }))
              }
            />
          </div>
          <div hidden={step !== 'membres'}>
            <MembersStep emails={emails} onChange={setEmails} />
          </div>

          {!canContinue && (
            <p className="text-sm text-muted">{t('onboarding.commissions.required')}</p>
          )}

          <div className="flex flex-col-reverse gap-2 border-t border-border pt-4 sm:flex-row sm:justify-between">
            <div>
              {index > 0 && (
                <Button
                  variant="ghost"
                  onClick={() => {
                    const previous = STEPS[index - 1];
                    if (previous) goTo(previous);
                  }}
                >
                  <ArrowLeft className="size-4" aria-hidden />
                  {t('onboarding.previous')}
                </Button>
              )}
            </div>
            <div className="flex flex-col-reverse gap-2 sm:flex-row">
              {SKIPPABLE.includes(step) && (
                <Button variant="secondary" onClick={next}>
                  {t('onboarding.skip')}
                </Button>
              )}
              <Button onClick={next} disabled={!canContinue}>
                {isLast ? t('onboarding.finish') : t('onboarding.next')}
                {isLast ? (
                  <Check className="size-4" aria-hidden />
                ) : (
                  <ArrowRight className="size-4" aria-hidden />
                )}
              </Button>
            </div>
          </div>
        </Card>
      </div>
    </div>
  );
}
