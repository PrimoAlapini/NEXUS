import { zodResolver } from '@hookform/resolvers/zod';
import { ArrowLeft, CheckCircle2, Mail } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { Link } from 'react-router-dom';
import { t } from '@/locales';
import { adminOrganisationPath, ROUTES } from '@/shared/config/routes';
import { applyApiError } from '@/shared/lib/formErrors';
import { Alert } from '@/shared/ui/Alert';
import { Button } from '@/shared/ui/Button';
import { Card } from '@/shared/ui/Card';
import { Field } from '@/shared/ui/Field';
import { Input } from '@/shared/ui/Input';
import { PageHeader } from '@/shared/ui/PageHeader';
import { buttonClasses } from '@/shared/ui/styles';
import { useCreateOrganisation } from '../api';
import { newOrganisationSchema, type NewOrganisationValues } from '../schemas';

/** Création d'une organisation et invitation de son SG (Super Admin). */
export function NewOrganisationPage() {
  const creation = useCreateOrganisation();
  const {
    register,
    handleSubmit,
    setError,
    reset,
    formState: { errors },
  } = useForm<NewOrganisationValues>({
    resolver: zodResolver(newOrganisationSchema),
    defaultValues: { name: '', code: '', sgEmail: '' },
  });

  const submit = handleSubmit((values) =>
    creation
      .mutateAsync(values)
      .catch((error: unknown) => applyApiError(error, setError, ['name', 'code', 'sgEmail'])),
  );

  function createAnother() {
    reset();
    creation.reset();
  }

  const created = creation.data;

  return (
    <div className="mx-auto max-w-2xl space-y-6">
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

      {created ? (
        <Card className="space-y-5 text-center">
          <span className="mx-auto grid size-12 place-items-center rounded-xl bg-primary-soft text-primary">
            <CheckCircle2 className="size-6" aria-hidden />
          </span>
          <div className="space-y-2" role="status">
            <h2 className="text-3xl font-semibold">{t('platform.create.doneTitle')}</h2>
            <p className="text-muted">
              {t('platform.create.doneDescription', {
                name: created.name,
                email: created.sg?.email ?? '',
              })}
            </p>
          </div>
          <div className="flex flex-col justify-center gap-2 sm:flex-row">
            <Link to={adminOrganisationPath(created.id)} className={buttonClasses()}>
              {t('platform.create.doneOpen')}
            </Link>
            <Button variant="secondary" onClick={createAnother}>
              {t('platform.create.doneAnother')}
            </Button>
          </div>
        </Card>
      ) : (
        <form onSubmit={submit} className="space-y-4" noValidate>
          {errors.root && <Alert tone="danger">{errors.root.message}</Alert>}
          <Card className="space-y-5">
            <h2 className="text-xl font-semibold">{t('platform.create.sectionOrganisation')}</h2>
            <Field label={t('platform.create.name')} error={errors.name?.message}>
              {(control) => (
                <Input
                  placeholder={t('platform.create.namePlaceholder')}
                  {...control}
                  {...register('name')}
                />
              )}
            </Field>
            <Field
              label={t('platform.create.code')}
              hint={t('platform.create.codeHint')}
              error={errors.code?.message}
            >
              {(control) => (
                <Input
                  placeholder="MDA"
                  autoComplete="off"
                  className="uppercase sm:max-w-48"
                  {...control}
                  {...register('code')}
                />
              )}
            </Field>
          </Card>

          <Card className="space-y-5">
            <h2 className="text-xl font-semibold">{t('platform.create.sectionSg')}</h2>
            <Field
              label={t('platform.create.sgEmail')}
              hint={t('platform.create.sgEmailHint')}
              error={errors.sgEmail?.message}
            >
              {(control) => (
                <Input
                  type="email"
                  autoComplete="off"
                  placeholder={t('auth.emailPlaceholder')}
                  {...control}
                  {...register('sgEmail')}
                />
              )}
            </Field>
            <Alert>{t('platform.create.notice')}</Alert>
          </Card>

          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Link to={ROUTES.adminOrganisations} className={buttonClasses({ variant: 'ghost' })}>
              {t('common.cancel')}
            </Link>
            <Button type="submit" loading={creation.isPending}>
              <Mail className="size-4" aria-hidden />
              {t('platform.create.submit')}
            </Button>
          </div>
        </form>
      )}
    </div>
  );
}
