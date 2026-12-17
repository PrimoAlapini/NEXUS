import { zodResolver } from '@hookform/resolvers/zod';
import { Building2, PenLine } from 'lucide-react';
import { useForm, useWatch } from 'react-hook-form';
import { t } from '@/locales';
import { applyApiError } from '@/shared/lib/formErrors';
import { fullName } from '@/shared/lib/fullName';
import { useCurrentUser } from '@/shared/session';
import type { Role } from '@/shared/domain';
import { Alert } from '@/shared/ui/Alert';
import { Avatar } from '@/shared/ui/Avatar';
import { Badge } from '@/shared/ui/Badge';
import { Button } from '@/shared/ui/Button';
import { Card } from '@/shared/ui/Card';
import { Field } from '@/shared/ui/Field';
import { PageHeader } from '@/shared/ui/PageHeader';
import { ThemeSwitcher } from '@/shared/ui/ThemeSwitcher';
import { useChangePassword } from '../api';
import { PasswordInput } from '../components/PasswordInput';
import { PasswordRules } from '../components/PasswordRules';
import { changePasswordSchema, type ChangePasswordValues } from '../schemas';

/** « Membre » n'est affiché que s'il est le seul rôle : les autres l'impliquent. */
function displayedRoles(roles: readonly Role[]): Role[] {
  const others = roles.filter((role) => role !== 'member');
  return others.length > 0 ? others : [...roles];
}

/** Profil et apparence (maquette 05). Sert aux deux espaces : organisation et Super Admin. */
export function ProfilePage() {
  const user = useCurrentUser();
  const changePassword = useChangePassword();
  const {
    register,
    handleSubmit,
    setError,
    reset,
    control: form,
    formState: { errors },
  } = useForm<ChangePasswordValues>({
    resolver: zodResolver(changePasswordSchema(user.email)),
    defaultValues: { currentPassword: '', newPassword: '', confirmation: '' },
  });
  const newPassword = useWatch({ control: form, name: 'newPassword' });

  const submit = handleSubmit(async (values) => {
    try {
      await changePassword.mutateAsync(values);
      reset();
    } catch (error) {
      applyApiError(error, setError, ['currentPassword', 'newPassword']);
    }
  });

  return (
    <div className="space-y-6">
      <PageHeader
        title={t('pages.profile')}
        description={
          user.organisation
            ? t('profile.orgSpace', { organisation: user.organisation.name })
            : t('profile.adminSpace')
        }
      />

      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <div className="space-y-4">
          {/* Identité */}
          <Card className="space-y-5">
            <div className="flex items-center gap-4">
              <Avatar name={fullName(user)} size="lg" />
              <div className="min-w-0">
                <h2 className="truncate text-2xl font-semibold">{fullName(user)}</h2>
                <p className="truncate text-sm text-muted">{user.email}</p>
              </div>
            </div>
            <ul className="flex flex-wrap gap-2">
              {user.organisation && (
                <li>
                  <Badge>
                    <Building2 className="size-3.5" aria-hidden />
                    {user.organisation.name}
                  </Badge>
                </li>
              )}
              {displayedRoles(user.roles).map((role) => (
                <li key={role}>
                  <Badge tone="primary">{t(`roles.${role}`)}</Badge>
                </li>
              ))}
              {user.commissions.map((commission) => (
                <li key={commission.id}>
                  <Badge>{t('profile.commission', { commission: commission.name })}</Badge>
                </li>
              ))}
            </ul>
            <p className="flex items-start gap-2 border-t border-border pt-4 text-sm text-muted">
              <PenLine className="mt-0.5 size-4 shrink-0" aria-hidden />
              {t('profile.signatureNotice')}
            </p>
          </Card>

          {/* Sécurité */}
          <Card className="space-y-5">
            <div className="space-y-1">
              <h2 className="text-2xl font-semibold">{t('profile.security')}</h2>
              <p className="text-sm text-muted">{t('profile.securityHint')}</p>
            </div>
            {errors.root && <Alert tone="danger">{errors.root.message}</Alert>}
            {changePassword.isSuccess && <Alert tone="success">{t('profile.saved')}</Alert>}
            <form onSubmit={submit} className="space-y-4" noValidate>
              <Field label={t('profile.currentPassword')} error={errors.currentPassword?.message}>
                {(control) => (
                  <PasswordInput
                    autoComplete="current-password"
                    {...control}
                    {...register('currentPassword')}
                  />
                )}
              </Field>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label={t('profile.newPassword')} error={errors.newPassword?.message}>
                  {(control) => (
                    <PasswordInput
                      autoComplete="new-password"
                      {...control}
                      {...register('newPassword')}
                    />
                  )}
                </Field>
                <Field label={t('auth.passwordConfirm')} error={errors.confirmation?.message}>
                  {(control) => (
                    <PasswordInput
                      autoComplete="new-password"
                      {...control}
                      {...register('confirmation')}
                    />
                  )}
                </Field>
              </div>
              <PasswordRules password={newPassword} email={user.email} />
              <Button type="submit" loading={changePassword.isPending}>
                {t('profile.submit')}
              </Button>
            </form>
          </Card>
        </div>

        {/* Apparence */}
        <Card className="space-y-4">
          <div className="space-y-1">
            <h2 className="text-2xl font-semibold">{t('theme.label')}</h2>
            <p className="text-sm text-muted">{t('profile.appearanceHint')}</p>
          </div>
          <ThemeSwitcher />
        </Card>
      </div>
    </div>
  );
}
