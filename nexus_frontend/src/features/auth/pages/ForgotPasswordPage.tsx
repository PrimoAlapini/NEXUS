import { zodResolver } from '@hookform/resolvers/zod';
import { ArrowLeft, KeyRound, MailCheck } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { Link } from 'react-router-dom';
import { t } from '@/locales';
import { ROUTES } from '@/shared/config/routes';
import { applyApiError } from '@/shared/lib/formErrors';
import { Alert } from '@/shared/ui/Alert';
import { Button } from '@/shared/ui/Button';
import { Field } from '@/shared/ui/Field';
import { Input } from '@/shared/ui/Input';
import { buttonClasses } from '@/shared/ui/styles';
import { useForgotPassword } from '../api';
import { AuthCard } from '../components/AuthCard';
import { forgotPasswordSchema, type ForgotPasswordValues } from '../schemas';

/** Demande d'un lien pour choisir un nouveau mot de passe. */
export function ForgotPasswordPage() {
  const forgotPassword = useForgotPassword();
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<ForgotPasswordValues>({
    resolver: zodResolver(forgotPasswordSchema),
    defaultValues: { email: '' },
  });

  const submit = handleSubmit(({ email }) =>
    forgotPassword
      .mutateAsync(email)
      .catch((error: unknown) => applyApiError(error, setError, ['email'])),
  );

  if (forgotPassword.isSuccess) {
    return (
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
    );
  }

  return (
    <AuthCard
      icon={KeyRound}
      eyebrow={t('auth.eyebrow')}
      title={t('auth.forgot.title')}
      description={t('auth.forgot.description')}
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
        <Button type="submit" size="lg" fullWidth loading={forgotPassword.isPending}>
          {t('auth.forgot.submit')}
        </Button>
      </form>
      <Link
        to={ROUTES.login}
        className="inline-flex items-center gap-2 text-sm font-semibold text-primary-text hover:underline"
      >
        <ArrowLeft className="size-4" aria-hidden />
        {t('auth.backToLogin')}
      </Link>
    </AuthCard>
  );
}
