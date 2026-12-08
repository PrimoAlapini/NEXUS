import { ArrowUp, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { t } from '@/locales';
import { Alert } from '@/shared/ui/Alert';
import { Badge } from '@/shared/ui/Badge';
import { Button } from '@/shared/ui/Button';
import { Checkbox } from '@/shared/ui/Checkbox';
import { Dialog } from '@/shared/ui/Dialog';
import { Field } from '@/shared/ui/Field';
import { Input } from '@/shared/ui/Input';
import { Select } from '@/shared/ui/Select';
import {
  ANSWER_TYPES,
  DEMO_TEMPLATE_QUESTIONS,
  TEMPLATE_TAGS,
  type Template,
  type TemplateQuestion,
} from '../demo';
import { FILE_INPUT_CLASSES } from '../fileInput';

interface TemplateVersionDialogProps {
  template: Template | null;
  organisationName: string;
  onClose: () => void;
}

/** Nouvelle version d'un modèle Word et de ses questions (maquette 37). */
export function TemplateVersionDialog({
  template,
  organisationName,
  onClose,
}: TemplateVersionDialogProps) {
  return (
    <Dialog
      open={template !== null}
      onClose={onClose}
      title={t('configuration.templates.newVersion')}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            {t('common.cancel')}
          </Button>
          <Button onClick={onClose}>{t('configuration.templates.import')}</Button>
        </>
      }
    >
      {template && (
        <TemplateForm key={template.type} template={template} organisationName={organisationName} />
      )}
    </Dialog>
  );
}

function TemplateForm({
  template,
  organisationName,
}: {
  template: Template;
  organisationName: string;
}) {
  // Démo : les questions se réordonnent et s'ajoutent dans la fenêtre, sans enregistrement.
  const [questions, setQuestions] = useState<TemplateQuestion[]>(DEMO_TEMPLATE_QUESTIONS);

  function moveUp(index: number) {
    setQuestions((current) => {
      const next = [...current];
      const [moved] = next.splice(index, 1);
      if (moved) next.splice(index - 1, 0, moved);
      return next;
    });
  }

  function addQuestion() {
    setQuestions((current) => [
      ...current,
      { section: '', key: '', label: '', answer: 'short', required: false },
    ]);
  }

  return (
    <div className="space-y-5">
      <Badge>{t(`documents.types.${template.type}.name`)}</Badge>

      <Field label={t('configuration.templates.title')}>
        {(control) => (
          <Input defaultValue={`${template.title} · ${organisationName}`} {...control} />
        )}
      </Field>
      <Field label={t('configuration.templates.file')}>
        {(control) => (
          <Input
            type="file"
            accept=".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
            className={FILE_INPUT_CLASSES}
            {...control}
          />
        )}
      </Field>

      <Alert tone="warning" title={t('configuration.templates.tagsTitle')}>
        {t('configuration.templates.tags', {
          body: TEMPLATE_TAGS.required,
          optional: TEMPLATE_TAGS.optional.join(', '),
        })}
      </Alert>

      <div className="space-y-1">
        <h3 className="font-semibold">{t('configuration.templates.questions')}</h3>
        <p className="text-sm text-muted">{t('configuration.templates.questionsHint')}</p>
      </div>

      <ol className="space-y-3">
        {questions.map((question, index) => (
          <li
            key={index}
            className="space-y-4 rounded-xl border border-border bg-surface-raised p-4"
          >
            <div className="flex items-center justify-between gap-2">
              <Badge>{String(index + 1).padStart(2, '0')}</Badge>
              <div className="flex gap-2">
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={index === 0}
                  onClick={() => moveUp(index)}
                  aria-label={t('configuration.templates.moveUp')}
                  title={t('configuration.templates.moveUp')}
                >
                  <ArrowUp className="size-4" aria-hidden />
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => setQuestions((current) => current.filter((_, i) => i !== index))}
                  aria-label={t('configuration.templates.remove')}
                  title={t('configuration.templates.remove')}
                >
                  <Trash2 className="size-4" aria-hidden />
                </Button>
              </div>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label={t('configuration.templates.section')}>
                {(control) => <Input defaultValue={question.section} {...control} />}
              </Field>
              <Field label={t('configuration.templates.key')}>
                {(control) => <Input defaultValue={question.key} {...control} />}
              </Field>
            </div>
            <Field label={t('configuration.templates.label')}>
              {(control) => <Input defaultValue={question.label} {...control} />}
            </Field>
            <div className="grid items-end gap-4 sm:grid-cols-2">
              <Field label={t('configuration.templates.answer')}>
                {(control) => (
                  <Select defaultValue={question.answer} {...control}>
                    {ANSWER_TYPES.map((type) => (
                      <option key={type} value={type}>
                        {t(`configuration.templates.answers.${type}`)}
                      </option>
                    ))}
                  </Select>
                )}
              </Field>
              <Checkbox
                label={t('configuration.templates.required')}
                defaultChecked={question.required}
                className="pb-3"
              />
            </div>
          </li>
        ))}
      </ol>

      <Button variant="secondary" fullWidth onClick={addQuestion}>
        <Plus className="size-4" aria-hidden />
        {t('configuration.templates.addQuestion')}
      </Button>
    </div>
  );
}
