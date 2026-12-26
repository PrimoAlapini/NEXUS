import { zodResolver } from '@hookform/resolvers/zod';
import type { ReactNode } from 'react';
import { useForm } from 'react-hook-form';
import { t } from '@/locales';
import { applyApiError } from '@/shared/lib/formErrors';
import { Alert } from '@/shared/ui/Alert';
import { Field } from '@/shared/ui/Field';
import { Input } from '@/shared/ui/Input';
import { useSaveMandate } from '../api';
import { mandateSchema, type MandateFormValues } from '../schemas';
import type { Mandate } from '../types';

interface MandateFormProps {
  /** Mandat à modifier ; absent : création. */
  mandate?: Mandate;
  /** Valeurs proposées pour une création. */
  defaults?: MandateFormValues;
  onSaved?: (mandate: Mandate) => void;
  actions: (saving: boolean) => ReactNode;
  nameHint?: string;
}

const EMPTY: MandateFormValues = { name: '', startDate: '', endDate: '' };

/** Nom et dates d'un mandat. */
export function MandateForm({ mandate, defaults, onSaved, actions, nameHint }: MandateFormProps) {
  const save = useSaveMandate();
  const {
    register,
    handleSubmit,
    setError,
    reset,
    formState: { errors },
  } = useForm<MandateFormValues>({
    resolver: zodResolver(mandateSchema),
    values: mandate
      ? { name: mandate.name, startDate: mandate.startDate, endDate: mandate.endDate }
      : (defaults ?? EMPTY),
  });

  const submit = handleSubmit((values) =>
    save
      .mutateAsync({ ...values, id: mandate?.id })
      .then((saved) => {
        if (!mandate) reset(defaults ?? EMPTY);
        onSaved?.(saved);
      })
      .catch((error: unknown) => applyApiError(error, setError, ['name', 'startDate', 'endDate'])),
  );

  return (
    <form onSubmit={submit} className="space-y-4" noValidate>
      {errors.root && <Alert tone="danger">{errors.root.message}</Alert>}
      <div className="grid gap-4 md:grid-cols-3">
        <Field
          label={t('configuration.mandates.name')}
          hint={nameHint}
          error={errors.name?.message}
        >
          {(control) => <Input placeholder="2027" {...control} {...register('name')} />}
        </Field>
        <Field label={t('configuration.mandates.start')} error={errors.startDate?.message}>
          {(control) => <Input type="date" {...control} {...register('startDate')} />}
        </Field>
        <Field label={t('configuration.mandates.end')} error={errors.endDate?.message}>
          {(control) => <Input type="date" {...control} {...register('endDate')} />}
        </Field>
      </div>
      {actions(save.isPending)}
    </form>
  );
}
