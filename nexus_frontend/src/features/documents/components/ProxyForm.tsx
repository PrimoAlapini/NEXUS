import { Download, PenLine } from 'lucide-react';
import { useState, type FormEvent } from 'react';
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
import { QueryState } from '@/shared/ui/QueryState';
import { Textarea } from '@/shared/ui/Textarea';
import { useActiveTemplates, useGenerateProxy, useProxyModel, type ProxyModel } from '../api';
import type { QuestionAnswer } from '../types';

/** Valeur lisible d'un champ dans l'aperçu. */
function shown(field: QuestionAnswer, value: string): string {
  if (!value) return '—';
  if (field.answerType === 'date') return formatDate(value);
  if (field.answerType === 'time') return value.replace(':', ' h ');
  return value;
}

/**
 * Procuration (maquette 10) : un formulaire qui produit directement le Word. Ses champs et son
 * texte fixe viennent du modèle général publié par le Super Admin. Aucun document n'est
 * enregistré dans NEXUS. L'aperçu à droite suit la saisie.
 */
export function ProxyForm({ user }: { user: User }) {
  const model = useProxyModel();
  return (
    <QueryState query={model}>{(data) => <ProxyFields user={user} model={data} />}</QueryState>
  );
}

function ProxyFields({ user, model }: { user: User; model: ProxyModel }) {
  const templates = useActiveTemplates();
  const generate = useGenerateProxy();
  const [values, setValues] = useState<Record<string, string>>(() =>
    Object.fromEntries(model.fields.map((field) => [field.code, ''])),
  );
  const missingTemplate =
    templates.data !== undefined && !templates.data.some((item) => item.documentType === 'PRO');
  const complete = model.fields.every((field) => !field.required || values[field.code]?.trim());

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    generate.mutate({
      values: Object.fromEntries(
        model.fields.map((field) => [field.code, values[field.code]?.trim() || null]),
      ),
    });
  }

  const error = generate.error ? toApiError(generate.error) : null;
  const fieldError = (code: string) => error?.fieldErrors[`values.${code}`]?.[0];
  const generalError =
    error && Object.keys(error.fieldErrors).length === 0 ? errorMessage(generate.error) : null;
  const fixedText = model.fixedText.replace(
    /\{(?:meta\.)?organisation\}/g,
    user.organisation?.name ?? '',
  );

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
          {model.fields.map((field) => (
            <Field
              key={field.code}
              label={field.text}
              hint={field.help || undefined}
              optional={!field.required}
              error={fieldError(field.code)}
            >
              {(control) => {
                const common = {
                  value: values[field.code] ?? '',
                  onChange: (event: { target: { value: string } }) =>
                    setValues((current) => ({ ...current, [field.code]: event.target.value })),
                  ...control,
                };
                if (field.answerType === 'text_long') {
                  return <Textarea rows={3} maxLength={10000} {...common} />;
                }
                if (field.answerType === 'date') return <Input type="date" {...common} />;
                if (field.answerType === 'time') return <Input type="time" {...common} />;
                if (field.answerType === 'number') {
                  return <Input inputMode="decimal" maxLength={40} {...common} />;
                }
                return <Input maxLength={500} {...common} />;
              }}
            </Field>
          ))}
          <Button
            type="submit"
            loading={generate.isPending}
            disabled={!complete || missingTemplate}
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
          <div className="grid grid-cols-[9rem_minmax(0,1fr)] gap-3 py-3">
            <dt className="text-sm text-muted">{t('documents.proxy.giver')}</dt>
            <dd className="min-w-0 font-semibold break-words">{fullName(user)}</dd>
          </div>
          {model.fields.map((field) => (
            <div key={field.code} className="grid grid-cols-[9rem_minmax(0,1fr)] gap-3 py-3">
              <dt className="text-sm text-muted">{field.text}</dt>
              <dd className="min-w-0 font-semibold break-words">
                {shown(field, values[field.code]?.trim() ?? '')}
              </dd>
            </div>
          ))}
        </dl>
        <blockquote className="rounded-xl border border-border bg-surface-raised px-4 py-3 font-serif text-sm leading-relaxed">
          {fixedText}
        </blockquote>
      </Card>
    </div>
  );
}
