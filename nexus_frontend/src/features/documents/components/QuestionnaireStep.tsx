import { ArrowRight, ClipboardList } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { t } from '@/locales';
import { errorMessage, toApiError } from '@/shared/api';
import { ROUTES } from '@/shared/config/routes';
import { Alert } from '@/shared/ui/Alert';
import { Button } from '@/shared/ui/Button';
import { Card } from '@/shared/ui/Card';
import { Field, type FieldControlProps } from '@/shared/ui/Field';
import { Input } from '@/shared/ui/Input';
import { Textarea } from '@/shared/ui/Textarea';
import { useSaveAnswers, useWriteDraft } from '../api';
import type { DocumentDetail, QuestionAnswer } from '../types';

interface QuestionnaireStepProps {
  document: DocumentDetail;
  /** Le brouillon vient d'être rédigé : on passe à sa relecture. */
  onDrafted: () => void;
}

/**
 * Questions du modèle figé pour ce document (maquette 11). Les réponses s'enregistrent à la
 * sortie (« reprendre plus tard ») ou avant la rédaction du brouillon.
 */
export function QuestionnaireStep({ document, onDrafted }: QuestionnaireStepProps) {
  const navigate = useNavigate();
  const [values, setValues] = useState<Record<string, string>>(() =>
    Object.fromEntries(document.questions.map((question) => [question.key, question.value ?? ''])),
  );
  const save = useSaveAnswers(document.id);
  const draft = useWriteDraft(document.id);
  const redraft = document.sections.length > 0;

  // Les réponses partent dans l'ordre des questions : l'indice de l'erreur est celui de la question.
  const fieldErrors = save.error ? toApiError(save.error).fieldErrors : {};
  const errorOf = (index: number) => fieldErrors[`answers.${index}.value`]?.[0];
  const generalError =
    (save.error && Object.keys(fieldErrors).length === 0 && errorMessage(save.error)) ||
    (draft.error && errorMessage(draft.error));

  const answers = () =>
    document.questions.map((question) => ({
      key: question.key,
      value: values[question.key]?.trim() || null,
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
    save.mutate(answers(), {
      onSuccess: () => draft.mutate(undefined, { onSuccess: onDrafted }),
    });
  }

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

        {document.questions.map((question, index) => (
          <Field
            key={question.key}
            label={`${index + 1}. ${question.label}`}
            hint={question.section}
            optional={!question.required}
            error={errorOf(index)}
          >
            {(control) => (
              <AnswerInput
                question={question}
                value={values[question.key] ?? ''}
                onChange={(value) =>
                  setValues((current) => ({ ...current, [question.key]: value }))
                }
                control={control}
              />
            )}
          </Field>
        ))}

        {generalError && <Alert tone="danger">{generalError}</Alert>}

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

interface AnswerInputProps {
  question: QuestionAnswer;
  value: string;
  onChange: (value: string) => void;
  control: FieldControlProps;
}

/** Le champ suit le type de réponse attendu par le modèle. */
function AnswerInput({ question, value, onChange, control }: AnswerInputProps) {
  const common = {
    value,
    onChange: (event: { target: { value: string } }) => onChange(event.target.value),
    ...control,
  };
  switch (question.answerType) {
    case 'long':
      return <Textarea rows={4} maxLength={10000} {...common} />;
    case 'number':
      return <Input inputMode="decimal" maxLength={40} {...common} />;
    case 'date':
      return <Input type="date" {...common} />;
    default:
      return <Input maxLength={500} {...common} />;
  }
}
