import { zodResolver } from '@hookform/resolvers/zod';
import { LinkIcon, MailOpen } from 'lucide-react';
import { useForm, useWatch } from 'react-hook-form';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { t } from '@/locales';
import { errorMessage } from '@/shared/api';
import { ROUTES } from '@/shared/config/routes';
import { applyApiError } from '@/shared/lib/formErrors';
import { Alert } from '@/shared/ui/Alert';
import { Button } from '@/shared/ui/Button';
import { Field } from '@/shared/ui/Field';
import { Input } from '@/shared/ui/Input';
import { Spinner } from '@/shared/ui/Spinner';
import { buttonClasses } from '@/shared/ui/styles';
import { isLinkExpired, useActivation, useInvitation, type Invitation } from '../api';
import { AuthCard } from '../components/AuthCard';
import { PasswordInput } from '../components/PasswordInput';
import { PasswordRules } from '../components/PasswordRules';
import { activationSchema, type ActivationValues } from '../schemas';

/** Activation du compte depuis le lien d'invitation (`?jeton=…`), inspirée de l'écran 32. */
export function ActivationPage() {
  const [params] = useSearchParams();
  const token = params.get('jeton') ?? '';
  const invitation = useInvitation(token);

  if (token === '' || isLinkExpired(invitation.error)) return <ExpiredLink />;
  if (invitation.error) return <Alert tone="danger">{errorMessage(invitation.error)}</Alert>;
  if (!invitation.data) {
    return (
      <div className="grid place-items-center">
        <Spinner />
      </div>
    );
  }
  return <ActivationForm token={token} invitation={invitation.data} />;
}

function ExpiredLink() {
  return (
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
  );
}

function ActivationForm({ token, invitation }: { token: string; invitation: Invitation }) {
  const navigate = useNavigate();
  const activation = useActivation(token);
  const {
    register,
    handleSubmit,
    setError,
    control: form,
    formState: { errors },
  } = useForm<ActivationValues>({
    resolver: zodResolver(activationSchema(invitation.email)),
    defaultValues: { firstName: '', lastName: '', password: '', confirmation: '' },
  });
  const password = useWatch({ control: form, name: 'password' });

  const submit = handleSubmit(async (values) => {
    try {
      await activation.mutateAsync(values);
      // L'espace organisation renvoie lui-même un Super Admin vers le sien.
      await navigate(ROUTES.app, { replace: true });
    } catch (error) {
      applyApiError(error, setError, ['firstName', 'lastName', 'password']);
    }
  });

  if (isLinkExpired(activation.error)) return <ExpiredLink />;

  return (
    <AuthCard
      icon={MailOpen}
      eyebrow={t('auth.activation.eyebrow')}
      title={t('auth.activation.title')}
      description={t('auth.activation.description', {
        organisation: invitation.organisation ?? t('auth.activation.platform'),
      })}
    >
      <form onSubmit={submit} className="space-y-5" noValidate>
        {errors.root && <Alert tone="danger">{errors.root.message}</Alert>}

        <Field label={t('auth.email')}>
          {(control) => (
            <Input type="email" value={invitation.email} disabled readOnly {...control} />
          )}
        </Field>

        <div className="grid gap-5 sm:grid-cols-2">
          <Field label={t('auth.activation.firstName')} error={errors.firstName?.message}>
            {(control) => (
              <Input autoComplete="given-name" {...control} {...register('firstName')} />
            )}
          </Field>
          <Field label={t('auth.activation.lastName')} error={errors.lastName?.message}>
            {(control) => (
              <Input autoComplete="family-name" {...control} {...register('lastName')} />
            )}
          </Field>
        </div>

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

        <PasswordRules password={password} email={invitation.email} />

        <Button type="submit" size="lg" fullWidth loading={activation.isPending}>
          {t('auth.activation.submit')}
        </Button>
      </form>
    </AuthCard>
  );
}
