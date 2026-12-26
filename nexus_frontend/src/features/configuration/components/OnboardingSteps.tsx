import { ArrowLeft, ArrowRight, Check, Plus, X } from 'lucide-react';
import { useState, type KeyboardEvent } from 'react';
import { t } from '@/locales';
import { errorMessage, toApiError } from '@/shared/api';
import { DOCUMENT_TYPE_CODES, type DocumentType } from '@/shared/domain';
import { Alert } from '@/shared/ui/Alert';
import { Badge } from '@/shared/ui/Badge';
import { Button } from '@/shared/ui/Button';
import { Field } from '@/shared/ui/Field';
import { Input } from '@/shared/ui/Input';
import { DOCUMENT_TYPE_ICONS } from '@/shared/ui/documentTypes';
import {
  useCommissions,
  useMandates,
  useMeetingTypes,
  useOrganisationSettings,
  useSaveCommissions,
  useSaveMeetingTypes,
  useSaveTemplate,
  useTemplates,
} from '../api';
import { areCommissionsValid, toDrafts, type DraftCommission } from '../commissions';
import { FILE_INPUT_CLASSES } from '../fileInput';
import { meetingTypeLines } from '../schemas';
import type { Mandate, TemplateSlot } from '../types';
import { CommissionsEditor } from './CommissionsEditor';
import { IdentityForm } from './IdentityForm';
import { LogoField } from './LogoField';
import { MandateForm } from './MandateForm';
import { MeetingTypesField } from './MeetingTypesField';
import { QueryState } from '@/shared/ui/QueryState';
import { DOCX_ACCEPT, DOCX_MAX_BYTES } from './TemplateVersionDialog';

/*
 * Les étapes de l'onboarding. Chacune enregistre ses données quand on passe à la suivante :
 * en revenant plus tard, le SG reprend là où il s'était arrêté.
 */

export interface StepProps {
  onNext: () => void;
  onBack?: () => void;
}

interface StepFooterProps {
  onBack?: () => void;
  onSkip?: () => void;
  /** Bouton principal : envoie le formulaire, ou appelle `onClick`. */
  onClick?: () => void;
  label?: string;
  loading?: boolean;
  disabled?: boolean;
  last?: boolean;
}

export function StepFooter({
  onBack,
  onSkip,
  onClick,
  label,
  loading,
  disabled,
  last,
}: StepFooterProps) {
  return (
    <div className="flex flex-col-reverse gap-2 border-t border-border pt-4 sm:flex-row sm:justify-between">
      <div>
        {onBack && (
          <Button variant="ghost" onClick={onBack}>
            <ArrowLeft className="size-4" aria-hidden />
            {t('onboarding.previous')}
          </Button>
        )}
      </div>
      <div className="flex flex-col-reverse gap-2 sm:flex-row">
        {onSkip && (
          <Button variant="secondary" onClick={onSkip}>
            {t('onboarding.skip')}
          </Button>
        )}
        <Button
          type={onClick ? 'button' : 'submit'}
          onClick={onClick}
          loading={loading}
          disabled={disabled}
        >
          {label ?? (last ? t('onboarding.finish') : t('onboarding.next'))}
          {last ? (
            <Check className="size-4" aria-hidden />
          ) : (
            <ArrowRight className="size-4" aria-hidden />
          )}
        </Button>
      </div>
    </div>
  );
}

/** Étape 1 : nom, devise, vocabulaire et logo. */
export function IdentityStep({ onNext }: StepProps) {
  return (
    <QueryState query={useOrganisationSettings()}>
      {(organisation) => (
        <div className="space-y-6">
          <div className="space-y-3">
            <h3 className="font-semibold">{t('configuration.identity.logo')}</h3>
            <LogoField organisation={organisation} />
          </div>
          <IdentityForm
            organisation={organisation}
            vocabularyHint={t('onboarding.identity.vocabularyHint')}
            onSaved={onNext}
            actions={(saving) => <StepFooter loading={saving} />}
          />
        </div>
      )}
    </QueryState>
  );
}

/** Étape 2 : le premier mandat (il devient le mandat actif) et les types de réunion. */
export function MandateStep({ onNext, onBack }: StepProps) {
  const mandates = useMandates();
  const meetingTypes = useMeetingTypes();
  return (
    <QueryState query={mandates}>
      {(list) => (
        <QueryState query={meetingTypes}>
          {(names) => (
            <MandateStepForm
              active={list.find((mandate) => mandate.isActive)}
              names={names}
              onNext={onNext}
              onBack={onBack}
            />
          )}
        </QueryState>
      )}
    </QueryState>
  );
}

function MandateStepForm({
  active,
  names,
  onNext,
  onBack,
}: StepProps & { active: Mandate | undefined; names: string[] }) {
  const [text, setText] = useState(names.join('\n'));
  const saveMeetingTypes = useSaveMeetingTypes();
  const year = new Date().getFullYear();

  return (
    <div className="space-y-5">
      {saveMeetingTypes.error && (
        <Alert tone="danger">{errorMessage(saveMeetingTypes.error)}</Alert>
      )}
      <MandateForm
        mandate={active}
        defaults={{ name: String(year), startDate: `${year}-01-01`, endDate: `${year}-12-31` }}
        nameHint={t('onboarding.mandate.nameHint')}
        onSaved={() =>
          saveMeetingTypes.mutate(meetingTypeLines(text).slice(0, 30), { onSuccess: onNext })
        }
        actions={(saving) => (
          <>
            <Alert>{t('onboarding.mandate.activeNotice')}</Alert>
            <MeetingTypesField value={text} onChange={setText} />
            <StepFooter onBack={onBack} loading={saving || saveMeetingTypes.isPending} />
          </>
        )}
      />
    </div>
  );
}

/** Étape 3 : les commissions du mandat actif (au moins une). */
export function CommissionsStep({ onNext, onBack }: StepProps) {
  const mandates = useMandates();
  const active = mandates.data?.find((mandate) => mandate.isActive);
  const commissions = useCommissions(active?.id);

  if (mandates.data && !active) {
    return (
      <div className="space-y-5">
        <Alert tone="warning">{t('onboarding.commissions.noMandate')}</Alert>
        <StepFooter onBack={onBack} onClick={onBack} label={t('onboarding.previous')} />
      </div>
    );
  }

  return (
    <QueryState query={commissions}>
      {(saved) =>
        active && (
          <CommissionsStepForm
            key={active.id}
            mandateId={active.id}
            initial={toDrafts(saved)}
            onNext={onNext}
            onBack={onBack}
          />
        )
      }
    </QueryState>
  );
}

function CommissionsStepForm({
  mandateId,
  initial,
  onNext,
  onBack,
}: StepProps & { mandateId: number; initial: DraftCommission[] }) {
  const [commissions, setCommissions] = useState(initial);
  const save = useSaveCommissions(mandateId);
  const ready = commissions.length > 0 && areCommissionsValid(commissions);

  return (
    <div className="space-y-5">
      <p className="text-sm text-muted">{t('onboarding.commissions.hint')}</p>
      <CommissionsEditor
        commissions={commissions}
        onChange={(next) => {
          save.reset();
          setCommissions(next);
        }}
      />
      {save.error && <Alert tone="danger">{errorMessage(save.error)}</Alert>}
      {!ready && <p className="text-sm text-muted">{t('onboarding.commissions.required')}</p>}
      <StepFooter
        onBack={onBack}
        disabled={!ready}
        loading={save.isPending}
        onClick={() =>
          save.mutate(commissions, {
            onSuccess: (saved) => {
              setCommissions(toDrafts(saved));
              onNext();
            },
          })
        }
      />
    </div>
  );
}

/** Étape 4 : un modèle Word par type de document, importé dès qu'il est choisi. */
export function TemplatesStep({ onNext, onBack }: StepProps) {
  return (
    <QueryState query={useTemplates()}>
      {(slots) => (
        <div className="space-y-5">
          <p className="text-sm text-muted">{t('onboarding.templates.hint')}</p>
          <ul className="divide-y divide-border rounded-xl border border-border">
            {DOCUMENT_TYPE_CODES.map((type) => (
              <TemplateRow
                key={type}
                type={type}
                slot={slots.find((slot) => slot.documentType === type)}
              />
            ))}
          </ul>
          <Alert>{t('onboarding.templates.questionsNotice')}</Alert>
          <StepFooter onBack={onBack} onSkip={onNext} onClick={onNext} />
        </div>
      )}
    </QueryState>
  );
}

function TemplateRow({ type, slot }: { type: DocumentType; slot: TemplateSlot | undefined }) {
  const save = useSaveTemplate();
  const [problem, setProblem] = useState<string | null>(null);
  const Icon = DOCUMENT_TYPE_ICONS[type];
  const active = slot?.active;

  function choose(file: File | undefined) {
    save.reset();
    setProblem(null);
    if (!file) return;
    if (!file.name.toLowerCase().endsWith('.docx')) {
      setProblem(t('configuration.templates.fileType'));
    } else if (file.size > DOCX_MAX_BYTES) {
      setProblem(t('configuration.templates.fileTooBig'));
    } else {
      // Questions absentes : l'API reprend celles du modèle actif, ou celles par défaut du type.
      save.mutate({ documentType: type, title: t(`documents.types.${type}.name`), file });
    }
  }

  return (
    <li className="space-y-3 p-4">
      <div className="flex items-center justify-between gap-3">
        <span className="flex items-center gap-3">
          <span className="grid size-9 shrink-0 place-items-center rounded-lg border border-primary/30 bg-primary-soft text-primary-text">
            <Icon className="size-4" aria-hidden />
          </span>
          <span>
            <span className="block text-xs font-bold tracking-[0.2em] text-muted">{type}</span>
            <span className="block font-semibold">{t(`documents.types.${type}.name`)}</span>
          </span>
        </span>
        {active && (
          <Badge tone="success" dot>
            {t('onboarding.templates.imported', { version: active.version })}
          </Badge>
        )}
      </div>
      <Field
        label={t('configuration.templates.file')}
        hint={active?.fileName ?? undefined}
        error={problem ?? (save.error ? toApiError(save.error).message : undefined)}
      >
        {(control) => (
          <Input
            type="file"
            accept={DOCX_ACCEPT}
            disabled={save.isPending}
            className={FILE_INPUT_CLASSES}
            onChange={(event) => choose(event.target.files?.[0])}
            {...control}
          />
        )}
      </Field>
      {save.isPending && <p className="text-sm text-muted">{t('onboarding.templates.sending')}</p>}
    </li>
  );
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

interface MembersStepProps {
  emails: string[];
  onChange: (next: string[]) => void;
  onFinish: () => void;
  onBack?: () => void;
  finishing: boolean;
  /** Erreurs de l'API, par adresse. */
  errors: Record<string, string>;
}

/** Étape 5 : inviter les membres par e-mail. Officiers et DP se désignent après. */
export function MembersStep({
  emails,
  onChange,
  onFinish,
  onBack,
  finishing,
  errors,
}: MembersStepProps) {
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
        <ul className="space-y-2">
          {emails.map((item) => (
            <li key={item} className="space-y-1">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-surface-raised py-1 pr-1 pl-3 text-sm">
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
              </span>
              {errors[item] && <p className="text-sm text-danger">{errors[item]}</p>}
            </li>
          ))}
        </ul>
      )}

      <StepFooter
        onBack={onBack}
        onClick={onFinish}
        loading={finishing}
        disabled={emails.length > 50}
        last
      />
    </div>
  );
}
