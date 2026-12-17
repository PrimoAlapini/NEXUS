import { Download, PenLine } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { t } from '@/locales';
import { DEMO_USERS } from '@/shared/demo';
import { fullName } from '@/shared/lib/fullName';
import type { User } from '@/shared/domain';
import { formatDate } from '@/shared/lib/format';
import { Alert } from '@/shared/ui/Alert';
import { Button } from '@/shared/ui/Button';
import { Card } from '@/shared/ui/Card';
import { Field } from '@/shared/ui/Field';
import { Input } from '@/shared/ui/Input';
import { Select } from '@/shared/ui/Select';
import { Textarea } from '@/shared/ui/Textarea';
import { DEMO_MEETINGS } from '../demo';

/**
 * Procuration (maquette 10) : un formulaire qui produit directement le Word.
 * Aucun document n'est enregistré dans NEXUS. L'aperçu à droite suit la saisie.
 */
export function ProxyForm({ user }: { user: User }) {
  // Membres de la même organisation, sauf soi-même.
  const members = Object.values(DEMO_USERS)
    .filter((member) => member.organisation && member.id !== user.id)
    .map(fullName);

  const [beneficiary, setBeneficiary] = useState(members[0] ?? '');
  const [meeting, setMeeting] = useState(DEMO_MEETINGS[0]);
  const [date, setDate] = useState('2026-12-12');
  const [downloaded, setDownloaded] = useState(false);

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setDownloaded(true);
  }

  const summary = [
    { label: t('documents.proxy.giver'), value: fullName(user) },
    { label: t('documents.proxy.beneficiary'), value: beneficiary },
    { label: t('documents.proxy.meeting'), value: meeting },
    { label: t('documents.proxy.meetingDate'), value: date ? formatDate(date) : '—' },
  ];

  return (
    <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
      <Card>
        <form onSubmit={handleSubmit} className="space-y-5" noValidate>
          {downloaded && <Alert tone="success">{t('documents.proxy.downloaded')}</Alert>}
          <Field label={t('documents.proxy.giver')}>
            {(control) => <Input value={fullName(user)} readOnly {...control} />}
          </Field>
          <Field label={t('documents.proxy.beneficiary')}>
            {(control) => (
              <Select
                value={beneficiary}
                onChange={(event) => setBeneficiary(event.target.value)}
                {...control}
              >
                {members.map((name) => (
                  <option key={name}>{name}</option>
                ))}
              </Select>
            )}
          </Field>
          <div className="grid gap-5 sm:grid-cols-2">
            <Field label={t('documents.proxy.meeting')}>
              {(control) => (
                <Select
                  value={meeting}
                  onChange={(event) => setMeeting(event.target.value)}
                  {...control}
                >
                  {DEMO_MEETINGS.map((name) => (
                    <option key={name}>{name}</option>
                  ))}
                </Select>
              )}
            </Field>
            <Field label={t('documents.proxy.meetingDate')}>
              {(control) => (
                <Input
                  type="date"
                  value={date}
                  onChange={(event) => setDate(event.target.value)}
                  {...control}
                />
              )}
            </Field>
          </div>
          <Field label={t('documents.proxy.place')} optional>
            {(control) => (
              <Input placeholder={t('documents.proxy.placePlaceholder')} {...control} />
            )}
          </Field>
          <Field label={t('documents.proxy.scope')} optional>
            {(control) => (
              <Textarea rows={3} placeholder={t('documents.proxy.scopePlaceholder')} {...control} />
            )}
          </Field>
          <Button type="submit">
            <Download className="size-4" aria-hidden />
            {t('documents.proxy.download')}
          </Button>
        </form>
      </Card>

      <Card className="space-y-4">
        <div className="flex items-center gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-lg border border-primary/30 bg-primary-soft text-primary-text">
            <PenLine className="size-5" aria-hidden />
          </span>
          <h2 className="text-2xl font-semibold">{t('documents.proxy.summaryTitle')}</h2>
        </div>
        <p className="text-sm text-muted">{t('documents.proxy.summaryHint')}</p>
        <dl className="divide-y divide-border">
          {summary.map((row) => (
            <div key={row.label} className="grid grid-cols-[9rem_minmax(0,1fr)] gap-3 py-3">
              <dt className="text-sm text-muted">{row.label}</dt>
              <dd className="font-semibold">{row.value}</dd>
            </div>
          ))}
        </dl>
      </Card>
    </div>
  );
}
