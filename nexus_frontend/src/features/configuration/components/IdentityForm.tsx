import { zodResolver } from '@hookform/resolvers/zod';
import type { ReactNode } from 'react';
import { useForm } from 'react-hook-form';
import { t } from '@/locales';
import { applyApiError } from '@/shared/lib/formErrors';
import { Alert } from '@/shared/ui/Alert';
import { Field } from '@/shared/ui/Field';
import { Input } from '@/shared/ui/Input';
import { useSaveIdentity } from '../api';
import { identitySchema, type IdentityFormValues } from '../schemas';
import type { OrganisationSettings } from '../types';

const FIELDS = [
  'name',
  'currency',
  'commissionLabel',
  'commissionHeadLabel',
  'validatorLabel',
] as const;

interface IdentityFormProps {
  organisation: OrganisationSettings;
  onSaved?: () => void;
  /** Boutons du bas ; `saving` : enregistrement en cours. */
  actions: (saving: boolean) => ReactNode;
  /** Message sous le titre « Vocabulaire » (onboarding). */
  vocabularyHint?: string;
  /** Message de succès affiché après l'enregistrement. */
  showSaved?: boolean;
}

/** Nom, devise et vocabulaire de l'organisation. Le sigle est affiché sans être modifiable. */
export function IdentityForm({
  organisation,
  onSaved,
  actions,
  vocabularyHint,
  showSaved,
}: IdentityFormProps) {
  const save = useSaveIdentity();
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isDirty },
  } = useForm<IdentityFormValues>({
    resolver: zodResolver(identitySchema),
    values: {
      name: organisation.name,
      currency: organisation.currency,
      commissionLabel: organisation.commissionLabel,
      commissionHeadLabel: organisation.commissionHeadLabel,
      validatorLabel: organisation.validatorLabel,
    },
  });

  const submit = handleSubmit((values) =>
    save
      .mutateAsync(identitySchema.parse(values))
      .then(() => onSaved?.())
      .catch((error: unknown) => applyApiError(error, setError, FIELDS)),
  );

  const text = (name: (typeof FIELDS)[number], label: string) => (
    <Field label={label} error={errors[name]?.message}>
      {(control) => <Input {...control} {...register(name)} />}
    </Field>
  );

  return (
    <form onSubmit={submit} className="space-y-5" noValidate>
      {errors.root && <Alert tone="danger">{errors.root.message}</Alert>}
      {showSaved && save.isSuccess && !isDirty && (
        <Alert tone="success">{t('configuration.saved')}</Alert>
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        {text('name', t('configuration.identity.name'))}
        <Field label={t('configuration.identity.code')} hint={t('configuration.identity.codeHint')}>
          {(control) => <Input value={organisation.code} readOnly disabled {...control} />}
        </Field>
        <Field
          label={t('configuration.identity.currency')}
          hint={t('configuration.identity.currencyHint')}
          error={errors.currency?.message}
        >
          {(control) => (
            <Input className="uppercase sm:max-w-32" {...control} {...register('currency')} />
          )}
        </Field>
      </div>
      <div className="space-y-4">
        <div className="space-y-1">
          <h3 className="font-semibold">{t('configuration.identity.vocabulary')}</h3>
          {vocabularyHint && <p className="text-sm text-muted">{vocabularyHint}</p>}
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          {text('commissionLabel', t('configuration.identity.commissionLabel'))}
          {text('commissionHeadLabel', t('configuration.identity.commissionHeadLabel'))}
          {text('validatorLabel', t('configuration.identity.validatorLabel'))}
        </div>
      </div>
      {actions(save.isPending)}
    </form>
  );
}
