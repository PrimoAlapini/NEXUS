import { Check, Plus, Star } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { t } from '@/locales';
import { errorMessage } from '@/shared/api';
import { formatDate } from '@/shared/lib/format';
import { Alert } from '@/shared/ui/Alert';
import { Badge } from '@/shared/ui/Badge';
import { Button } from '@/shared/ui/Button';
import { Field } from '@/shared/ui/Field';
import { Select } from '@/shared/ui/Select';
import { useActivateMandate, useMandates, useMeetingTypes, useSaveMeetingTypes } from '../api';
import { meetingTypeLines } from '../schemas';
import type { Mandate } from '../types';
import { MandateForm } from './MandateForm';
import { MeetingTypesField } from './MeetingTypesField';
import { QueryState } from '@/shared/ui/QueryState';
import { SectionCard } from './SectionCard';

/**
 * Mandats et types de réunion (maquette 35).
 * Les commissions de chaque mandat se créent dans l'onglet Commissions.
 */
export function MandatesTab() {
  return (
    <div className="space-y-4">
      <QueryState query={useMandates()}>
        {(mandates) => <ActiveMandateCard mandates={mandates} />}
      </QueryState>

      <QueryState query={useMeetingTypes()}>
        {(names) => <MeetingTypesCard names={names} />}
      </QueryState>

      <SectionCard title={t('configuration.mandates.addTitle')}>
        <MandateForm
          onSaved={(mandate) =>
            toast.success(t('configuration.mandates.added', { name: mandate.name }))
          }
          actions={(saving) => (
            <Button type="submit" variant="secondary" loading={saving}>
              <Plus className="size-4" aria-hidden />
              {t('configuration.mandates.add')}
            </Button>
          )}
        />
      </SectionCard>
    </div>
  );
}

function ActiveMandateCard({ mandates }: { mandates: Mandate[] }) {
  const active = mandates.find((mandate) => mandate.isActive);
  const [selectedId, setSelectedId] = useState<number | undefined>(undefined);
  const activate = useActivateMandate();
  const selected = mandates.find((mandate) => mandate.id === (selectedId ?? active?.id));

  if (mandates.length === 0) {
    return (
      <SectionCard title={t('configuration.mandates.title')}>
        <Alert tone="warning">{t('configuration.mandates.none')}</Alert>
      </SectionCard>
    );
  }

  return (
    <SectionCard
      title={t('configuration.mandates.title')}
      aside={
        selected && (
          <Badge>
            {formatDate(selected.startDate)} — {formatDate(selected.endDate)}
          </Badge>
        )
      }
    >
      <Field
        label={t('configuration.mandates.active')}
        hint={t('configuration.mandates.activeHint')}
      >
        {(control) => (
          <Select
            value={selected?.id ?? ''}
            onChange={(event) => setSelectedId(Number(event.target.value))}
            {...control}
          >
            {!active && <option value="">{t('configuration.mandates.chooseActive')}</option>}
            {mandates.map((mandate) => (
              <option key={mandate.id} value={mandate.id}>
                {mandate.isActive
                  ? t('configuration.commissions.activeOption', { name: mandate.name })
                  : mandate.name}
              </option>
            ))}
          </Select>
        )}
      </Field>
      {activate.error && <Alert tone="danger">{errorMessage(activate.error)}</Alert>}
      <Button
        disabled={!selected || selected.isActive}
        loading={activate.isPending}
        onClick={() =>
          selected &&
          activate.mutate(selected.id, {
            onSuccess: (mandate) => {
              setSelectedId(undefined);
              toast.success(t('configuration.mandates.activated', { name: mandate.name }));
            },
          })
        }
      >
        <Star className="size-4" aria-hidden />
        {t('configuration.mandates.activate')}
      </Button>
    </SectionCard>
  );
}

function MeetingTypesCard({ names }: { names: string[] }) {
  const [text, setText] = useState(names.join('\n'));
  const save = useSaveMeetingTypes();
  const lines = meetingTypeLines(text);
  const tooLong = lines.find((line) => line.length > 120);
  const problem =
    lines.length > 30
      ? t('configuration.mandates.meetingTypesTooMany')
      : tooLong
        ? t('configuration.mandates.meetingTypeTooLong')
        : undefined;

  return (
    <SectionCard title={t('configuration.mandates.meetingTypesTitle')}>
      <MeetingTypesField
        value={text}
        error={problem}
        onChange={(value) => {
          save.reset();
          setText(value);
        }}
      />
      {save.error && <Alert tone="danger">{errorMessage(save.error)}</Alert>}
      {save.isSuccess && <Alert tone="success">{t('configuration.saved')}</Alert>}
      <Button
        disabled={problem !== undefined}
        loading={save.isPending}
        onClick={() => save.mutate(lines)}
      >
        <Check className="size-4" aria-hidden />
        {t('configuration.save')}
      </Button>
    </SectionCard>
  );
}
