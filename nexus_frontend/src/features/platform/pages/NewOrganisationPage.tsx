import { ArrowLeft, CheckCircle2, Mail } from 'lucide-react';
import type { FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { t } from '@/locales';
import { adminOrganisationPath, ROUTES } from '@/shared/config/routes';
import { useDemoState } from '@/shared/hooks/useDemoState';
import { Alert } from '@/shared/ui/Alert';
import { Button } from '@/shared/ui/Button';
import { Card } from '@/shared/ui/Card';
import { DemoStateBar } from '@/shared/ui/DemoStateBar';
import { Field } from '@/shared/ui/Field';
import { Input } from '@/shared/ui/Input';
import { PageHeader } from '@/shared/ui/PageHeader';
import { buttonClasses } from '@/shared/ui/styles';

const STATES = ['form', 'created'] as const;

// Démo : l'organisation « en attente » des données de démo.
const DEMO_CREATED = { id: 3, email: 'secretariat@mda.test' };

/** Création d'une organisation et invitation de son SG (Super Admin). */
export function NewOrganisationPage() {
  const [state, setState] = useDemoState(STATES, 'form');

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setState('created');
  }

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <DemoStateBar
        value={state}
        onChange={setState}
        options={[
          { value: 'form', label: t('demo.state.form') },
          { value: 'created', label: t('demo.state.created') },
        ]}
      />

      <PageHeader
        eyebrow={
          <Link
            to={ROUTES.adminOrganisations}
            className="inline-flex items-center gap-1.5 hover:text-foreground"
          >
            <ArrowLeft className="size-4" aria-hidden />
            {t('platform.create.back')}
          </Link>
        }
        title={t('pages.newOrganisation')}
        description={t('platform.create.description')}
      />

      {state === 'created' ? (
        <Card className="space-y-5 text-center">
          <span className="mx-auto grid size-12 place-items-center rounded-xl bg-primary-soft text-primary">
            <CheckCircle2 className="size-6" aria-hidden />
          </span>
          <div className="space-y-2">
            <h2 className="text-3xl font-semibold">{t('platform.create.doneTitle')}</h2>
            <p className="text-muted">
              {t('platform.create.doneDescription', { email: DEMO_CREATED.email })}
            </p>
          </div>
          <div className="flex flex-col justify-center gap-2 sm:flex-row">
            <Link to={adminOrganisationPath(DEMO_CREATED.id)} className={buttonClasses()}>
              {t('platform.create.doneOpen')}
            </Link>
            <button
              type="button"
              onClick={() => setState('form')}
              className={buttonClasses({ variant: 'secondary' })}
            >
              {t('platform.create.doneAnother')}
            </button>
          </div>
        </Card>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          <Card className="space-y-5">
            <h2 className="text-xl font-semibold">{t('platform.create.sectionOrganisation')}</h2>
            <Field label={t('platform.create.name')}>
              {(control) => (
                <Input placeholder={t('platform.create.namePlaceholder')} {...control} />
              )}
            </Field>
            <Field label={t('platform.create.code')} hint={t('platform.create.codeHint')}>
              {(control) => (
                <Input placeholder="MDA" className="uppercase sm:max-w-48" {...control} />
              )}
            </Field>
          </Card>

          <Card className="space-y-5">
            <h2 className="text-xl font-semibold">{t('platform.create.sectionSg')}</h2>
            <Field label={t('platform.create.sgEmail')} hint={t('platform.create.sgEmailHint')}>
              {(control) => (
                <Input
                  type="email"
                  autoComplete="off"
                  placeholder={t('auth.emailPlaceholder')}
                  {...control}
                />
              )}
            </Field>
            <Alert>{t('platform.create.notice')}</Alert>
          </Card>

          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Link to={ROUTES.adminOrganisations} className={buttonClasses({ variant: 'ghost' })}>
              {t('common.cancel')}
            </Link>
            <Button type="submit">
              <Mail className="size-4" aria-hidden />
              {t('platform.create.submit')}
            </Button>
          </div>
        </form>
      )}
    </div>
  );
}
