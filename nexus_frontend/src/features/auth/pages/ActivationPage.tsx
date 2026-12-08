import { LinkIcon, MailOpen } from 'lucide-react';
import type { FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { t } from '@/locales';
import { ROUTES } from '@/shared/config/routes';
import { useDemoState } from '@/shared/hooks/useDemoState';
import { Button } from '@/shared/ui/Button';
import { DemoStateBar } from '@/shared/ui/DemoStateBar';
import { Field } from '@/shared/ui/Field';
import { Input } from '@/shared/ui/Input';
import { buttonClasses } from '@/shared/ui/styles';
import { AuthCard } from '../components/AuthCard';
import { PasswordInput } from '../components/PasswordInput';
import { PasswordRules } from '../components/PasswordRules';

const STATES = ['form', 'expired'] as const;

/** Données de démo : viendront du lien d'invitation. */
const DEMO_INVITATION = { organisation: 'Atelier Sillage', email: 'lina@sillage.test' };

/** Activation du compte depuis le lien d'invitation (SG ou membre), inspirée de l'écran 32. */
export function ActivationPage() {
  const [state, setState] = useDemoState(STATES, 'form');
  const navigate = useNavigate();

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    navigate(ROUTES.app);
  }

  return (
    <div className="space-y-4">
      <DemoStateBar
        value={state}
        onChange={setState}
        options={[
          { value: 'form', label: t('demo.state.form') },
          { value: 'expired', label: t('demo.state.expired') },
        ]}
      />

      {state === 'expired' ? (
        <AuthCard
          icon={LinkIcon}
          tone="warning"
          title={t('auth.activation.expiredTitle')}
          description={t('auth.activation.expiredDescription')}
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
          icon={MailOpen}
          eyebrow={t('auth.activation.eyebrow')}
          title={t('auth.activation.title')}
          description={t('auth.activation.description', {
            organisation: DEMO_INVITATION.organisation,
          })}
        >
          <form onSubmit={handleSubmit} className="space-y-5" noValidate>
            <Field label={t('auth.email')}>
              {(control) => (
                <Input type="email" value={DEMO_INVITATION.email} disabled readOnly {...control} />
              )}
            </Field>

            <div className="grid gap-5 sm:grid-cols-2">
              <Field label={t('auth.activation.firstName')}>
                {(control) => <Input autoComplete="given-name" {...control} />}
              </Field>
              <Field label={t('auth.activation.lastName')}>
                {(control) => <Input autoComplete="family-name" {...control} />}
              </Field>
            </div>

            <Field label={t('auth.password')}>
              {(control) => <PasswordInput autoComplete="new-password" {...control} />}
            </Field>
            <Field label={t('auth.passwordConfirm')}>
              {(control) => <PasswordInput autoComplete="new-password" {...control} />}
            </Field>

            <PasswordRules />

            <Button type="submit" size="lg" fullWidth>
              {t('auth.activation.submit')}
            </Button>
          </form>
        </AuthCard>
      )}
    </div>
  );
}
