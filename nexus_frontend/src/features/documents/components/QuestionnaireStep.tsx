import { ArrowRight, ClipboardList, Plus, Sparkles, Trash2 } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { t } from '@/locales';
import { errorMessage, toApiError } from '@/shared/api';
import { ROUTES } from '@/shared/config/routes';
import { Alert } from '@/shared/ui/Alert';
import { Badge } from '@/shared/ui/Badge';
import { Button } from '@/shared/ui/Button';
import { Card } from '@/shared/ui/Card';
import { Field, type FieldControlProps } from '@/shared/ui/Field';
import { Input } from '@/shared/ui/Input';
import { Textarea } from '@/shared/ui/Textarea';
import { useSaveAnswers, useWriteDraft } from '../api';
import type { AnswerValue, DocumentDetail, QuestionAnswer, TableRow } from '../types';

interface QuestionnaireStepProps {
  document: DocumentDetail;
  /** Le brouillon vient d'être rédigé : on passe à sa relecture. */
  onDrafted: () => void;
}

/** Réponse telle qu'elle part à l'API : texte nettoyé, lignes de tableau vides retirées. */
function toAnswer(question: QuestionAnswer, value: AnswerValue): AnswerValue {
  if (question.answerType === 'table') {
    const rows = (Array.isArray(value) ? value : []).filter((row) =>
      Object.values(row).some((cell) => cell.trim()),
    );
    return rows.length > 0 ? rows : null;
  }
  return typeof value === 'string' && value.trim() ? value.trim() : null;
}

/** Questions consécutives d'une même rubrique, sous un même intertitre. */
function groupBySection(questions: readonly QuestionAnswer[]) {
  const groups: { section: string; items: { question: QuestionAnswer; index: number }[] }[] = [];
  questions.forEach((question, index) => {
    const last = groups.at(-1);
    if (last && last.section === question.section) last.items.push({ question, index });
    else groups.push({ section: question.section, items: [{ question, index }] });
  });
  return groups;
}

/**
 * Questionnaire du modèle général figé pour ce document (maquette 11). Les réponses
 * s'enregistrent à la sortie (« reprendre plus tard ») ou avant la rédaction du brouillon,
 * confiée à l'IA : elle est refusée tant qu'une réponse obligatoire manque.
 */
export function QuestionnaireStep({ document, onDrafted }: QuestionnaireStepProps) {
  const navigate = useNavigate();
  const [values, setValues] = useState<Record<string, AnswerValue>>(() =>
    Object.fromEntries(
      document.questions.map((question) => [
        question.code,
        question.value ?? (question.answerType === 'table' ? [] : ''),
      ]),
    ),
  );
  const save = useSaveAnswers(document.id);
  const draft = useWriteDraft(document.id);
  const redraft = document.sections.length > 0;

  // Les réponses partent dans l'ordre des questions : l'indice de l'erreur est celui de la question.
  const saveErrors = save.error ? toApiError(save.error).fieldErrors : {};
  // La rédaction refusée signale les questions par leur code.
  const draftErrors = draft.error ? toApiError(draft.error).fieldErrors : {};
  const errorOf = (index: number, code: string) => {
    const prefix = `answers.${index}.value`;
    const key = Object.keys(saveErrors).find(
      (name) => name === prefix || name.startsWith(`${prefix}.`),
    );
    return (key && saveErrors[key]?.[0]) || draftErrors[`answers.${code}`]?.[0];
  };
  const incomplete = Object.keys(draftErrors).length;
  const generalError =
    (save.error && Object.keys(saveErrors).length === 0 && errorMessage(save.error)) ||
    (draft.error && incomplete === 0 && errorMessage(draft.error));

  const answers = () =>
    document.questions.map((question) => ({
      code: question.code,
      value: toAnswer(question, values[question.code] ?? null),
    }));

  function saveForLater() {
    save.mutate(answers(), {
      onSuccess: () => {
        toast.success(t('documents.questionnaire.saved'));
        void navigate(ROUTES.documents);
      },
    });
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    draft.reset();
    save.mutate(answers(), {
      onSuccess: () => draft.mutate(undefined, { onSuccess: onDrafted }),
    });
  }

  const update = (code: string, value: AnswerValue) =>
    setValues((current) => ({ ...current, [code]: value }));

  return (
    <Card>
      <form onSubmit={handleSubmit} className="space-y-6" noValidate>
        <div className="flex items-start gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-lg border border-primary/30 bg-primary-soft text-primary-text">
            <ClipboardList className="size-5" aria-hidden />
          </span>
          <div>
            <h2 className="text-2xl font-semibold">{t('documents.questionnaire.title')}</h2>
            <p className="text-sm text-muted">{t('documents.questionnaire.hint')}</p>
          </div>
        </div>

        {redraft && <Alert>{t('documents.questionnaire.redraftNotice')}</Alert>}

        {groupBySection(document.questions).map((group) => (
          <fieldset key={group.items[0]?.question.code} className="space-y-5">
            {group.section && (
              <legend className="mb-1 border-b border-border pb-2 text-sm font-bold tracking-wide text-muted uppercase">
                {group.section}
              </legend>
            )}
            {group.items.map(({ question, index }) => (
              <Field
                key={question.code}
                label={
                  <span className="inline-flex flex-wrap items-center gap-2">
                    {`${index + 1}. ${question.text}`}
                    {question.prefilled && (
                      <Badge tone="neutral">{t('documents.questionnaire.prefilled')}</Badge>
                    )}
                  </span>
                }
                hint={hintOf(question)}
                optional={!question.required}
                error={errorOf(index, question.code)}
              >
                {(control) => (
                  <AnswerInput
                    question={question}
                    value={values[question.code] ?? null}
                    onChange={(value) => update(question.code, value)}
                    control={control}
                  />
                )}
              </Field>
            ))}
          </fieldset>
        ))}

        {incomplete > 0 && (
          <Alert tone="danger">
            {t('documents.questionnaire.incomplete', { count: incomplete })}
          </Alert>
        )}
        {generalError && <Alert tone="danger">{generalError}</Alert>}
        {draft.isPending && (
          <Alert>
            <span className="inline-flex items-center gap-2">
              <Sparkles className="size-4 shrink-0" aria-hidden />
              {t('documents.questionnaire.aiWriting')}
            </span>
          </Alert>
        )}

        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button
            variant="secondary"
            onClick={saveForLater}
            disabled={save.isPending || draft.isPending}
          >
            {t('documents.questionnaire.saveLater')}
          </Button>
          <Button type="submit" loading={save.isPending || draft.isPending}>
            {redraft ? t('documents.questionnaire.redraft') : t('documents.questionnaire.submit')}
            <ArrowRight className="size-4" aria-hidden />
          </Button>
        </div>
      </form>
    </Card>
  );
}

function hintOf(question: QuestionAnswer): string | undefined {
  const parts = [question.help];
  if (question.minChars > 0 && question.answerType.startsWith('text')) {
    parts.push(t('documents.questionnaire.minChars', { count: question.minChars }));
  }
  return parts.filter(Boolean).join(' ') || undefined;
}

interface AnswerInputProps {
  question: QuestionAnswer;
  value: AnswerValue;
  onChange: (value: AnswerValue) => void;
  control: FieldControlProps;
}

/** Le champ suit le type de réponse attendu par le modèle. */
function AnswerInput({ question, value, onChange, control }: AnswerInputProps) {
  if (question.answerType === 'table') {
    return (
      <TableAnswer
        question={question}
        rows={Array.isArray(value) ? value : []}
        onChange={onChange}
        control={control}
      />
    );
  }
  const common = {
    value: typeof value === 'string' ? value : '',
    onChange: (event: { target: { value: string } }) => onChange(event.target.value),
    ...control,
  };
  switch (question.answerType) {
    case 'text_long':
      return <Textarea rows={4} maxLength={10000} {...common} />;
    case 'number':
      return <Input inputMode="decimal" maxLength={40} {...common} />;
    case 'date':
      return <Input type="date" {...common} />;
    case 'time':
      return <Input type="time" {...common} />;
    default:
      return <Input maxLength={500} {...common} />;
  }
}

interface TableAnswerProps {
  question: QuestionAnswer;
  rows: TableRow[];
  onChange: (rows: TableRow[]) => void;
  control: FieldControlProps;
}

const emptyRow = (question: QuestionAnswer): TableRow =>
  Object.fromEntries(question.columns.map((column) => [column.code, '']));

/** Réponse en tableau : une ligne par élément, ajoutée ou retirée librement. */
function TableAnswer({ question, rows, onChange, control }: TableAnswerProps) {
  const setCell = (index: number, code: string, cell: string) =>
    onChange(rows.map((row, at) => (at === index ? { ...row, [code]: cell } : row)));

  return (
    <div className="space-y-2">
      {rows.length > 0 && (
        <div className="overflow-x-auto rounded-xl border border-border">
          <table className="w-full min-w-[28rem] border-collapse text-sm">
            <thead className="bg-surface-raised">
              <tr>
                {question.columns.map((column) => (
                  <th key={column.code} scope="col" className="px-2 py-2 text-left font-semibold">
                    {column.label}
                  </th>
                ))}
                <th scope="col" className="w-10">
                  <span className="sr-only">{t('documents.questionnaire.rowActions')}</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row, index) => (
                <tr key={index} className="border-t border-border">
                  {question.columns.map((column, position) => (
                    <td key={column.code} className="p-1.5 align-top">
                      <Input
                        {...(index === 0 && position === 0 ? control : {})}
                        aria-label={`${column.label} · ${t('documents.questionnaire.row', { number: index + 1 })}`}
                        value={row[column.code] ?? ''}
                        onChange={(event) => setCell(index, column.code, event.target.value)}
                        type={column.type === 'date' ? 'date' : 'text'}
                        inputMode={column.type === 'number' ? 'decimal' : undefined}
                        maxLength={500}
                      />
                    </td>
                  ))}
                  <td className="p-1.5 align-top">
                    <Button
                      variant="ghost"
                      size="sm"
                      aria-label={t('documents.questionnaire.removeRow', { number: index + 1 })}
                      onClick={() => onChange(rows.filter((_, at) => at !== index))}
                    >
                      <Trash2 className="size-4" aria-hidden />
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <Button
        variant="secondary"
        size="sm"
        {...(rows.length === 0 ? control : {})}
        onClick={() => onChange([...rows, emptyRow(question)])}
        disabled={rows.length >= 50}
      >
        <Plus className="size-4" aria-hidden />
        {t('documents.questionnaire.addRow')}
      </Button>
    </div>
  );
}
