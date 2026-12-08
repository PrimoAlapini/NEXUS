import { CheckCircle2, KeyRound, LinkIcon } from 'lucide-react';
import type { FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { t } from '@/locales';
import { ROUTES } from '@/shared/config/routes';
import { useDemoState } from '@/shared/hooks/useDemoState';
import { Button } from '@/shared/ui/Button';
import { DemoStateBar } from '@/shared/ui/DemoStateBar';
import { Field } from '@/shared/ui/Field';
import { buttonClasses } from '@/shared/ui/styles';
import { AuthCard } from '../components/AuthCard';
import { PasswordInput } from '../components/PasswordInput';
import { PasswordRules } from '../components/PasswordRules';

const STATES = ['form', 'done', 'expired'] as const;

/** Choix d'un nouveau mot de passe depuis le lien reçu par e-mail. */
export function ResetPasswordPage() {
  const [state, setState] = useDemoState(STATES, 'form');

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setState('done');
  }

  return (
    <div className="space-y-4">
      <DemoStateBar
        value={state}
        onChange={setState}
        options={[
          { value: 'form', label: t('demo.state.form') },
          { value: 'done', label: t('demo.state.done') },
          { value: 'expired', label: t('demo.state.expired') },
        ]}
      />

      {state === 'done' && (
        <AuthCard
          icon={CheckCircle2}
          title={t('auth.reset.doneTitle')}
          description={t('auth.reset.doneDescription')}
        >
          <Link to={ROUTES.login} className={buttonClasses({ size: 'lg' }, 'w-full')}>
            {t('auth.login.submit')}
          </Link>
        </AuthCard>
      )}

      {state === 'expired' && (
        <AuthCard
          icon={LinkIcon}
          tone="warning"
          title={t('auth.activation.expiredTitle')}
          description={t('auth.reset.expiredDescription')}
        >
          <Link
            to={ROUTES.forgotPassword}
            className={buttonClasses({ variant: 'secondary', size: 'lg' }, 'w-full')}
          >
            {t('auth.forgot.title')}
          </Link>
        </AuthCard>
      )}

      {state === 'form' && (
        <AuthCard
          icon={KeyRound}
          eyebrow={t('auth.eyebrow')}
          title={t('auth.reset.title')}
          description={t('auth.reset.description')}
        >
          <form onSubmit={handleSubmit} className="space-y-5" noValidate>
            <Field label={t('auth.password')}>
              {(control) => <PasswordInput autoComplete="new-password" {...control} />}
            </Field>
            <Field label={t('auth.passwordConfirm')}>
              {(control) => <PasswordInput autoComplete="new-password" {...control} />}
            </Field>
            <PasswordRules />
            <Button type="submit" size="lg" fullWidth>
              {t('auth.reset.submit')}
            </Button>
          </form>
        </AuthCard>
      )}
    </div>
  );
}
