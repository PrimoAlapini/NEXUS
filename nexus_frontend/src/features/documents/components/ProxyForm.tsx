import { Download, PenLine } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { useMeetingTypes } from '@/features/configuration';
import { useMembers } from '@/features/members';
import { t } from '@/locales';
import { errorMessage, toApiError } from '@/shared/api';
import type { User } from '@/shared/domain';
import { formatDate } from '@/shared/lib/format';
import { fullName } from '@/shared/lib/fullName';
import { Alert } from '@/shared/ui/Alert';
import { Button } from '@/shared/ui/Button';
import { Card } from '@/shared/ui/Card';
import { Field } from '@/shared/ui/Field';
import { Input } from '@/shared/ui/Input';
import { Select } from '@/shared/ui/Select';
import { Textarea } from '@/shared/ui/Textarea';
import { useActiveTemplates, useGenerateProxy } from '../api';

/** Nom d'un membre actif (ses prénom et nom sont remplis depuis l'activation). */
const memberName = (member: { firstName: string | null; lastName: string | null; email: string }) =>
  [member.firstName, member.lastName].filter(Boolean).join(' ') || member.email;

/** Date du jour au format des champs date : AAAA-MM-JJ (heure locale). */
function today(): string {
  const now = new Date();
  return new Date(now.getTime() - now.getTimezoneOffset() * 60_000).toISOString().slice(0, 10);
}

/**
 * Procuration (maquette 10) : un formulaire qui produit directement le Word.
 * Aucun document n'est enregistré dans NEXUS. L'aperçu à droite suit la saisie.
 */
export function ProxyForm({ user }: { user: User }) {
  const members = useMembers('');
  const meetings = useMeetingTypes();
  const templates = useActiveTemplates();
  const generate = useGenerateProxy();

  // Membres actifs de l'organisation, sauf soi-même.
  const beneficiaries = (members.data ?? []).filter(
    (member) => member.status === 'active' && member.id !== user.id,
  );
  const meetingNames = meetings.data ?? [];
  const missingTemplate =
    templates.data !== undefined && !templates.data.some((item) => item.documentType === 'PRO');

  const [beneficiaryId, setBeneficiaryId] = useState('');
  const [meeting, setMeeting] = useState('');
  const [date, setDate] = useState(today);
  const [place, setPlace] = useState('');
  const [scope, setScope] = useState('');

  const chosenMeeting = meeting || meetingNames[0] || '';
  const beneficiary = beneficiaries.find((member) => String(member.id) === beneficiaryId);

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (!beneficiary) return;
    generate.mutate({
      beneficiaryId: beneficiary.id,
      meeting: chosenMeeting.trim(),
      meetingDate: date,
      place: place.trim() || null,
      scope: scope.trim() || null,
    });
  }

  const error = generate.error ? toApiError(generate.error) : null;
  const fieldError = (name: string) => error?.fieldErrors[name]?.[0];
  const generalError =
    error && Object.keys(error.fieldErrors).length === 0 ? errorMessage(generate.error) : null;

  const summary = [
    { label: t('documents.proxy.giver'), value: fullName(user) },
    {
      label: t('documents.proxy.beneficiary'),
      value: beneficiary ? memberName(beneficiary) : '—',
    },
    { label: t('documents.proxy.meeting'), value: chosenMeeting || '—' },
    { label: t('documents.proxy.meetingDate'), value: date ? formatDate(date) : '—' },
    ...(place.trim() ? [{ label: t('documents.proxy.place'), value: place.trim() }] : []),
  ];

  return (
    <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
      <Card>
        <form onSubmit={handleSubmit} className="space-y-5" noValidate>
          {missingTemplate && (
            <Alert tone="warning" title={t('documents.proxy.noTemplateTitle')}>
              {t('documents.proxy.noTemplate')}
            </Alert>
          )}
          {generate.isSuccess && <Alert tone="success">{t('documents.proxy.downloaded')}</Alert>}
          {generalError && <Alert tone="danger">{generalError}</Alert>}

          <Field label={t('documents.proxy.giver')}>
            {(control) => <Input value={fullName(user)} readOnly {...control} />}
          </Field>
          <Field
            label={t('documents.proxy.beneficiary')}
            error={fieldError('beneficiaryId')}
            hint={
              members.isSuccess && beneficiaries.length === 0
                ? t('documents.proxy.noMember')
                : undefined
            }
          >
            {(control) => (
              <Select
                value={beneficiaryId}
                onChange={(event) => setBeneficiaryId(event.target.value)}
                {...control}
              >
                <option value="">{t('documents.proxy.chooseBeneficiary')}</option>
                {beneficiaries.map((member) => (
                  <option key={member.id} value={member.id}>
                    {memberName(member)}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <div className="grid gap-5 sm:grid-cols-2">
            <Field label={t('documents.proxy.meeting')} error={fieldError('meeting')}>
              {(control) =>
                meetingNames.length > 0 ? (
                  <Select
                    value={chosenMeeting}
                    onChange={(event) => setMeeting(event.target.value)}
                    {...control}
                  >
                    {meetingNames.map((name) => (
                      <option key={name}>{name}</option>
                    ))}
                  </Select>
                ) : (
                  <Input
                    value={meeting}
                    maxLength={150}
                    onChange={(event) => setMeeting(event.target.value)}
                    {...control}
                  />
                )
              }
            </Field>
            <Field label={t('documents.proxy.meetingDate')} error={fieldError('meetingDate')}>
              {(control) => (
                <Input
                  type="date"
                  min={today()}
                  value={date}
                  onChange={(event) => setDate(event.target.value)}
                  {...control}
                />
              )}
            </Field>
          </div>
          <Field label={t('documents.proxy.place')} optional error={fieldError('place')}>
            {(control) => (
              <Input
                value={place}
                maxLength={150}
                onChange={(event) => setPlace(event.target.value)}
                placeholder={t('documents.proxy.placePlaceholder')}
                {...control}
              />
            )}
          </Field>
          <Field label={t('documents.proxy.scope')} optional error={fieldError('scope')}>
            {(control) => (
              <Textarea
                rows={3}
                value={scope}
                maxLength={1000}
                onChange={(event) => setScope(event.target.value)}
                placeholder={t('documents.proxy.scopePlaceholder')}
                {...control}
              />
            )}
          </Field>
          <Button
            type="submit"
            loading={generate.isPending}
            disabled={!beneficiary || !chosenMeeting.trim() || !date || missingTemplate}
          >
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
              <dd className="min-w-0 font-semibold break-words">{row.value}</dd>
            </div>
          ))}
        </dl>
      </Card>
    </div>
  );
}
