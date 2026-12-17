import { zodResolver } from '@hookform/resolvers/zod';
import { ArrowRight, LogIn, ScanLine } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { Link, Navigate, useLocation } from 'react-router-dom';
import { t } from '@/locales';
import { ROUTES } from '@/shared/config/routes';
import { isSuperAdmin } from '@/shared/domain';
import { applyApiError } from '@/shared/lib/formErrors';
import { useSession } from '@/shared/session';
import { Alert } from '@/shared/ui/Alert';
import { Button } from '@/shared/ui/Button';
import { Field } from '@/shared/ui/Field';
import { Input } from '@/shared/ui/Input';
import { Spinner } from '@/shared/ui/Spinner';
import { useLogin } from '../api';
import { AuthCard } from '../components/AuthCard';
import { PasswordInput } from '../components/PasswordInput';
import { loginSchema, type LoginValues } from '../schemas';

/** Connexion par e-mail et mot de passe (remplace l'écran 01 de la maquette). */
export function LoginPage() {
  const session = useSession();
  const login = useLogin();
  const { state } = useLocation() as { state: { from?: string } | null };
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<LoginValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: '', password: '' },
  });

  // Déjà connecté, ou connexion réussie : page demandée au départ, sinon accueil de l'espace.
  if (session.data) {
    const home = isSuperAdmin(session.data.roles) ? ROUTES.adminOrganisations : ROUTES.app;
    return <Navigate to={state?.from ?? home} replace />;
  }
  if (session.isPending) {
    return (
      <div className="grid place-items-center">
        <Spinner />
      </div>
    );
  }

  const submit = handleSubmit((values) =>
    login
      .mutateAsync(values)
      .catch((error: unknown) => applyApiError(error, setError, ['email', 'password'])),
  );

  return (
    <AuthCard
      icon={LogIn}
      eyebrow={t('auth.eyebrow')}
      title={t('auth.login.title')}
      description={t('auth.login.description')}
    >
      <form onSubmit={submit} className="space-y-5" noValidate>
        {errors.root && <Alert tone="danger">{errors.root.message}</Alert>}

        <Field label={t('auth.email')} error={errors.email?.message}>
          {(control) => (
            <Input
              type="email"
              autoComplete="email"
              placeholder={t('auth.emailPlaceholder')}
              {...control}
              {...register('email')}
            />
          )}
        </Field>

        <div className="space-y-1.5">
          <Field label={t('auth.password')} error={errors.password?.message}>
            {(control) => (
              <PasswordInput
                autoComplete="current-password"
                {...control}
                {...register('password')}
              />
            )}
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

        <Button type="submit" size="lg" fullWidth loading={login.isPending}>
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
  );
}
