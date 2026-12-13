import { Check, Plus, X } from 'lucide-react';
import { useState, type KeyboardEvent } from 'react';
import { t } from '@/locales';
import { DOCUMENT_TYPE_CODES, type DocumentType } from '@/shared/domain';
import { Alert } from '@/shared/ui/Alert';
import { Badge } from '@/shared/ui/Badge';
import { Button } from '@/shared/ui/Button';
import { Field } from '@/shared/ui/Field';
import { Input } from '@/shared/ui/Input';
import { Textarea } from '@/shared/ui/Textarea';
import { DOCUMENT_TYPE_ICONS } from '@/shared/ui/documentTypes';
import type { DraftCommission } from '../commissions';
import { DEMO_ACTIVE_MANDATE, DEMO_IDENTITY, DEMO_MEETING_TYPES } from '../demo';
import { FILE_INPUT_CLASSES } from '../fileInput';
import { CommissionsEditor } from './CommissionsEditor';

/*
 * Les étapes de l'onboarding. Démo : les champs sont pré-remplis et rien n'est enregistré.
 * Avec l'API, chaque « Suivant » enregistrera son étape (l'étape en cours se déduit des
 * données déjà saisies, voir architecture-bdd.md §2.3).
 */

/** Étape 1 : nom, sigle, devise, vocabulaire et logo. */
export function IdentityStep() {
  const text = (name: keyof typeof DEMO_IDENTITY, label: string, hint?: string) => (
    <Field label={label} hint={hint}>
      {(control) => <Input defaultValue={DEMO_IDENTITY[name]} {...control} />}
    </Field>
  );

  return (
    <div className="space-y-5">
      <div className="grid gap-4 sm:grid-cols-2">
        {text('name', t('configuration.identity.name'))}
        {text('code', t('configuration.identity.code'), t('configuration.identity.codeHint'))}
        {text('currency', t('configuration.identity.currency'))}
      </div>
      <div className="space-y-4">
        <div className="space-y-1">
          <h3 className="font-semibold">{t('configuration.identity.vocabulary')}</h3>
          <p className="text-sm text-muted">{t('onboarding.identity.vocabularyHint')}</p>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          {text('commissionLabel', t('configuration.identity.commissionLabel'))}
          {text('commissionHeadLabel', t('configuration.identity.commissionHeadLabel'))}
          {text('validatorLabel', t('configuration.identity.validatorLabel'))}
        </div>
      </div>
      <Field
        label={t('configuration.identity.logoFile')}
        hint={t('configuration.identity.logoHint')}
        optional
      >
        {(control) => (
          <Input
            type="file"
            accept="image/png,image/jpeg,image/webp"
            className={FILE_INPUT_CLASSES}
            {...control}
          />
        )}
      </Field>
    </div>
  );
}

/** Étape 2 : le premier mandat (il devient le mandat actif) et les types de réunion. */
export function MandateStep() {
  return (
    <div className="space-y-5">
      <div className="grid gap-4 md:grid-cols-3">
        <Field label={t('configuration.mandates.name')} hint={t('onboarding.mandate.nameHint')}>
          {(control) => <Input defaultValue={DEMO_ACTIVE_MANDATE.name} {...control} />}
        </Field>
        <Field label={t('configuration.mandates.start')}>
          {(control) => <Input type="date" defaultValue={DEMO_ACTIVE_MANDATE.start} {...control} />}
        </Field>
        <Field label={t('configuration.mandates.end')}>
          {(control) => <Input type="date" defaultValue={DEMO_ACTIVE_MANDATE.end} {...control} />}
        </Field>
      </div>
      <Alert>{t('onboarding.mandate.activeNotice')}</Alert>
      <Field
        label={t('configuration.mandates.meetingTypes')}
        hint={t('configuration.mandates.meetingTypesHint')}
      >
        {(control) => <Textarea defaultValue={DEMO_MEETING_TYPES.join('\n')} {...control} />}
      </Field>
    </div>
  );
}

/** Étape 3 : les commissions du premier mandat (au moins une). */
export function CommissionsStep({
  commissions,
  onChange,
}: {
  commissions: DraftCommission[];
  onChange: (next: DraftCommission[]) => void;
}) {
  return (
    <div className="space-y-5">
      <p className="text-sm text-muted">{t('onboarding.commissions.hint')}</p>
      <CommissionsEditor commissions={commissions} onChange={onChange} />
    </div>
  );
}

/** Étape 4 : un modèle Word par type de document. Les questions se règlent ensuite. */
export function TemplatesStep({
  files,
  onChange,
}: {
  files: Partial<Record<DocumentType, string>>;
  onChange: (type: DocumentType, fileName: string | undefined) => void;
}) {
  return (
    <div className="space-y-5">
      <p className="text-sm text-muted">{t('onboarding.templates.hint')}</p>
      <ul className="divide-y divide-border rounded-xl border border-border">
        {DOCUMENT_TYPE_CODES.map((type) => {
          const Icon = DOCUMENT_TYPE_ICONS[type];
          const file = files[type];
          return (
            <li key={type} className="space-y-3 p-4">
              <div className="flex items-center justify-between gap-3">
                <span className="flex items-center gap-3">
                  <span className="grid size-9 shrink-0 place-items-center rounded-lg border border-primary/30 bg-primary-soft text-primary-text">
                    <Icon className="size-4" aria-hidden />
                  </span>
                  <span>
                    <span className="block text-xs font-bold tracking-[0.2em] text-muted">
                      {type}
                    </span>
                    <span className="block font-semibold">{t(`documents.types.${type}.name`)}</span>
                  </span>
                </span>
                {file && (
                  <Badge tone="success" dot>
                    {t('onboarding.templates.imported')}
                  </Badge>
                )}
              </div>
              <Field label={t('configuration.templates.file')}>
                {(control) => (
                  <Input
                    type="file"
                    accept=".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                    className={FILE_INPUT_CLASSES}
                    onChange={(event) => onChange(type, event.target.files?.[0]?.name)}
                    {...control}
                  />
                )}
              </Field>
            </li>
          );
        })}
      </ul>
      <Alert>{t('onboarding.templates.questionsNotice')}</Alert>
    </div>
  );
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Étape 5 : inviter les membres par e-mail. Officiers et DP se désignent après. */
export function MembersStep({
  emails,
  onChange,
}: {
  emails: string[];
  onChange: (next: string[]) => void;
}) {
  const [email, setEmail] = useState('');
  const value = email.trim().toLowerCase();
  const error =
    value === ''
      ? undefined
      : !EMAIL_PATTERN.test(value)
        ? t('onboarding.members.invalidEmail')
        : emails.includes(value)
          ? t('onboarding.members.duplicateEmail')
          : undefined;

  function add() {
    if (!value || error) return;
    onChange([...emails, value]);
    setEmail('');
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key !== 'Enter') return;
    event.preventDefault();
    add();
  }

  return (
    <div className="space-y-5">
      <p className="text-sm text-muted">{t('onboarding.members.hint')}</p>
      <div className="flex flex-col gap-2 sm:flex-row sm:items-start">
        <Field label={t('members.invite.email')} error={error} className="flex-1">
          {(control) => (
            <Input
              type="email"
              autoComplete="off"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="louise@exemple.fr"
              {...control}
            />
          )}
        </Field>
        <Button variant="secondary" onClick={add} disabled={!value || !!error} className="sm:mt-7">
          <Plus className="size-4" aria-hidden />
          {t('onboarding.members.add')}
        </Button>
      </div>

      {emails.length > 0 && (
        <ul className="flex flex-wrap gap-2">
          {emails.map((item) => (
            <li
              key={item}
              className="flex items-center gap-1.5 rounded-full border border-border bg-surface-raised py-1 pr-1 pl-3 text-sm"
            >
              <Check className="size-3.5 text-primary-text" aria-hidden />
              {item}
              <button
                type="button"
                onClick={() => onChange(emails.filter((other) => other !== item))}
                aria-label={t('onboarding.members.remove', { email: item })}
                className="grid size-6 place-items-center rounded-full text-muted hover:bg-surface hover:text-foreground"
              >
                <X className="size-3.5" aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
