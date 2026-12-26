import { t } from '@/locales';
import { Field } from '@/shared/ui/Field';
import { Textarea } from '@/shared/ui/Textarea';

interface MeetingTypesFieldProps {
  value: string;
  onChange: (value: string) => void;
  error?: string;
}

/** Types de réunion proposés dans les procurations, un par ligne. */
export function MeetingTypesField({ value, onChange, error }: MeetingTypesFieldProps) {
  return (
    <Field
      label={t('configuration.mandates.meetingTypes')}
      hint={t('configuration.mandates.meetingTypesHint')}
      error={error}
    >
      {(control) => (
        <Textarea value={value} onChange={(event) => onChange(event.target.value)} {...control} />
      )}
    </Field>
  );
}
