import { ArrowRight, LogIn, ScanLine } from 'lucide-react';
import type { FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { t } from '@/locales';
import { ROUTES } from '@/shared/config/routes';
import { useDemoState } from '@/shared/hooks/useDemoState';
import { Alert } from '@/shared/ui/Alert';
import { Button } from '@/shared/ui/Button';
import { DemoStateBar } from '@/shared/ui/DemoStateBar';
import { Field } from '@/shared/ui/Field';
import { Input } from '@/shared/ui/Input';
import { AuthCard } from '../components/AuthCard';
import { PasswordInput } from '../components/PasswordInput';

const STATES = ['form', 'error', 'disabled'] as const;

/** Connexion par e-mail et mot de passe (remplace l'écran 01 de la maquette). */
export function LoginPage() {
  const [state, setState] = useDemoState(STATES, 'form');
  const navigate = useNavigate();

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    // Démo : pas de vérification, on entre dans l'espace (le profil de démo choisit lequel).
    navigate(ROUTES.app);
  }

  return (
    <div className="space-y-4">
      <DemoStateBar
        value={state}
        onChange={setState}
        options={[
          { value: 'form', label: t('demo.state.form') },
          { value: 'error', label: t('demo.state.error') },
          { value: 'disabled', label: t('demo.state.disabled') },
        ]}
      />

      <AuthCard
        icon={LogIn}
        eyebrow={t('auth.eyebrow')}
        title={t('auth.login.title')}
        description={t('auth.login.description')}
      >
        <form onSubmit={handleSubmit} className="space-y-5" noValidate>
          {state === 'error' && <Alert tone="danger">{t('auth.login.errorInvalid')}</Alert>}
          {state === 'disabled' && <Alert tone="warning">{t('auth.login.errorDisabled')}</Alert>}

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

          <div className="space-y-1.5">
            <Field label={t('auth.password')}>
              {(control) => <PasswordInput autoComplete="current-password" {...control} />}
            </Field>
            <div className="text-right">
              <Link
                to={ROUTES.forgotPassword}
                className="text-sm font-semibold text-primary-text hover:underline"
              >
                {t('auth.login.forgot')}
              </Link>
            </div>
          </div>

          <Button type="submit" size="lg" fullWidth>
            {t('auth.login.submit')}
            <ArrowRight className="size-4" aria-hidden />
          </Button>
        </form>

        <div className="space-y-3 border-t border-border pt-5 text-sm">
          <p className="text-muted">{t('auth.login.noAccount')}</p>
          <Link
            to={ROUTES.verification}
            className="inline-flex items-center gap-2 font-semibold text-primary-text hover:underline"
          >
            <ScanLine className="size-4" aria-hidden />
            {t('auth.login.verify')}
          </Link>
        </div>
      </AuthCard>
    </div>
  );
}
