import { Check, Plus } from 'lucide-react';
import { useState } from 'react';
import { t } from '@/locales';
import { formatDate } from '@/shared/lib/format';
import { Badge } from '@/shared/ui/Badge';
import { Button } from '@/shared/ui/Button';
import { Field } from '@/shared/ui/Field';
import { Input } from '@/shared/ui/Input';
import { Select } from '@/shared/ui/Select';
import { Textarea } from '@/shared/ui/Textarea';
import { DEMO_ACTIVE_MANDATE, DEMO_MANDATES, DEMO_MEETING_TYPES } from '../demo';
import { SectionCard } from './SectionCard';

/**
 * Mandats et types de réunion (maquette 35).
 * Les commissions sont fixes : pas de catalogue ici, le SG les attribue dans Affectations.
 */
export function MandatesTab() {
  const [active, setActive] = useState(DEMO_ACTIVE_MANDATE);
  return (
    <div className="space-y-4">
      <SectionCard
        title={t('configuration.mandates.title')}
        aside={
          <Badge>
            {formatDate(active.start)} — {formatDate(active.end)}
          </Badge>
        }
      >
        <Field label={t('configuration.mandates.active')}>
          {(control) => (
            <Select
              value={active.name}
              onChange={(event) =>
                setActive(
                  DEMO_MANDATES.find((mandate) => mandate.name === event.target.value) ?? active,
                )
              }
              {...control}
            >
              {DEMO_MANDATES.map((mandate) => (
                <option key={mandate.name} value={mandate.name}>
                  {mandate.name}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field
          label={t('configuration.mandates.meetingTypes')}
          hint={t('configuration.mandates.meetingTypesHint')}
        >
          {(control) => <Textarea defaultValue={DEMO_MEETING_TYPES.join('\n')} {...control} />}
        </Field>
        <Button>
          <Check className="size-4" aria-hidden />
          {t('configuration.save')}
        </Button>
      </SectionCard>

      <SectionCard title={t('configuration.mandates.addTitle')}>
        <div className="grid gap-4 md:grid-cols-3">
          <Field label={t('configuration.mandates.name')}>
            {(control) => <Input placeholder="2027" {...control} />}
          </Field>
          <Field label={t('configuration.mandates.start')}>
            {(control) => <Input type="date" {...control} />}
          </Field>
          <Field label={t('configuration.mandates.end')}>
            {(control) => <Input type="date" {...control} />}
          </Field>
        </div>
        <Button variant="secondary">
          <Plus className="size-4" aria-hidden />
          {t('configuration.mandates.add')}
        </Button>
      </SectionCard>
    </div>
  );
}
