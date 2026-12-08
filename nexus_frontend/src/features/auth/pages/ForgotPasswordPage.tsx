import { ArrowLeft, KeyRound, MailCheck } from 'lucide-react';
import type { FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { t } from '@/locales';
import { ROUTES } from '@/shared/config/routes';
import { useDemoState } from '@/shared/hooks/useDemoState';
import { Button } from '@/shared/ui/Button';
import { DemoStateBar } from '@/shared/ui/DemoStateBar';
import { Field } from '@/shared/ui/Field';
import { Input } from '@/shared/ui/Input';
import { buttonClasses } from '@/shared/ui/styles';
import { AuthCard } from '../components/AuthCard';

const STATES = ['form', 'sent'] as const;

function BackToLogin() {
  return (
    <Link
      to={ROUTES.login}
      className="inline-flex items-center gap-2 text-sm font-semibold text-primary-text hover:underline"
    >
      <ArrowLeft className="size-4" aria-hidden />
      {t('auth.backToLogin')}
    </Link>
  );
}

/** Demande d'un lien pour choisir un nouveau mot de passe. */
export function ForgotPasswordPage() {
  const [state, setState] = useDemoState(STATES, 'form');

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setState('sent'); // Démo : affiche directement la confirmation.
  }

  return (
    <div className="space-y-4">
      <DemoStateBar
        value={state}
        onChange={setState}
        options={[
          { value: 'form', label: t('demo.state.form') },
          { value: 'sent', label: t('demo.state.sent') },
        ]}
      />

      {state === 'sent' ? (
        <AuthCard
          icon={MailCheck}
          title={t('auth.forgot.sentTitle')}
          description={t('auth.forgot.sentDescription')}
        >
          <Link
            to={ROUTES.login}
            className={buttonClasses({ variant: 'secondary', size: 'lg' }, 'w-full')}
          >
            {t('auth.backToLogin')}
          </Link>
        </AuthCard>
      ) : (
        <AuthCard
          icon={KeyRound}
          eyebrow={t('auth.eyebrow')}
          title={t('auth.forgot.title')}
          description={t('auth.forgot.description')}
        >
          <form onSubmit={handleSubmit} className="space-y-5" noValidate>
            <Field label={t('auth.email')}>
              {(control) => (
                <Input
                  type="email"
                  autoComplete="email"
                  placeholder={t('auth.emailPlaceholder')}
                  {...control}
                />
              )}
            </Field>
            <Button type="submit" size="lg" fullWidth>
              {t('auth.forgot.submit')}
            </Button>
          </form>
          <BackToLogin />
        </AuthCard>
      )}
    </div>
  );
}
