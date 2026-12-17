import { zodResolver } from '@hookform/resolvers/zod';
import { CheckCircle2, KeyRound, LinkIcon } from 'lucide-react';
import { useForm, useWatch } from 'react-hook-form';
import { Link, useSearchParams } from 'react-router-dom';
import { t } from '@/locales';
import { errorMessage } from '@/shared/api';
import { ROUTES } from '@/shared/config/routes';
import { applyApiError } from '@/shared/lib/formErrors';
import { Alert } from '@/shared/ui/Alert';
import { Button } from '@/shared/ui/Button';
import { Field } from '@/shared/ui/Field';
import { Spinner } from '@/shared/ui/Spinner';
import { buttonClasses } from '@/shared/ui/styles';
import { isLinkExpired, useResetLink, useResetPassword } from '../api';
import { AuthCard } from '../components/AuthCard';
import { PasswordInput } from '../components/PasswordInput';
import { PasswordRules } from '../components/PasswordRules';
import { resetPasswordSchema, type ResetPasswordValues } from '../schemas';

/** Choix d'un nouveau mot de passe depuis le lien reçu par e-mail (`?jeton=…`). */
export function ResetPasswordPage() {
  const [params] = useSearchParams();
  const token = params.get('jeton') ?? '';
  const link = useResetLink(token);
  const resetPassword = useResetPassword(token);
  const {
    register,
    handleSubmit,
    setError,
    control: form,
    formState: { errors },
  } = useForm<ResetPasswordValues>({
    resolver: zodResolver(resetPasswordSchema),
    defaultValues: { password: '', confirmation: '' },
  });
  const password = useWatch({ control: form, name: 'password' });

  const submit = handleSubmit((values) =>
    resetPassword
      .mutateAsync(values.password)
      .catch((error: unknown) => applyApiError(error, setError, ['password'])),
  );

  if (resetPassword.isSuccess) {
    return (
      <AuthCard
        icon={CheckCircle2}
        title={t('auth.reset.doneTitle')}
        description={t('auth.reset.doneDescription')}
      >
        <Link to={ROUTES.login} className={buttonClasses({ size: 'lg' }, 'w-full')}>
          {t('auth.login.submit')}
        </Link>
      </AuthCard>
    );
  }

  if (token === '' || isLinkExpired(link.error) || isLinkExpired(resetPassword.error)) {
    return (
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
    );
  }

  if (link.error) return <Alert tone="danger">{errorMessage(link.error)}</Alert>;
  if (link.isPending) {
    return (
      <div className="grid place-items-center">
        <Spinner />
      </div>
    );
  }

  return (
    <AuthCard
      icon={KeyRound}
      eyebrow={t('auth.eyebrow')}
      title={t('auth.reset.title')}
      description={t('auth.reset.description')}
    >
      <form onSubmit={submit} className="space-y-5" noValidate>
        {errors.root && <Alert tone="danger">{errors.root.message}</Alert>}
        <Field label={t('auth.password')} error={errors.password?.message}>
          {(control) => (
            <PasswordInput autoComplete="new-password" {...control} {...register('password')} />
          )}
        </Field>
        <Field label={t('auth.passwordConfirm')} error={errors.confirmation?.message}>
          {(control) => (
            <PasswordInput autoComplete="new-password" {...control} {...register('confirmation')} />
          )}
        </Field>
        <PasswordRules password={password} />
        <Button type="submit" size="lg" fullWidth loading={resetPassword.isPending}>
          {t('auth.reset.submit')}
        </Button>
      </form>
    </AuthCard>
  );
}
