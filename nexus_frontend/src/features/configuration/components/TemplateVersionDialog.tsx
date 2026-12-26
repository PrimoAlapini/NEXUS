import { ArrowUp, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { t } from '@/locales';
import { toApiError } from '@/shared/api';
import { Alert } from '@/shared/ui/Alert';
import { Badge } from '@/shared/ui/Badge';
import { Button } from '@/shared/ui/Button';
import { Checkbox } from '@/shared/ui/Checkbox';
import { Dialog } from '@/shared/ui/Dialog';
import { Field } from '@/shared/ui/Field';
import { Input } from '@/shared/ui/Input';
import { Select } from '@/shared/ui/Select';
import { useSaveTemplate } from '../api';
import { FILE_INPUT_CLASSES } from '../fileInput';
import {
  ANSWER_TYPES,
  TEMPLATE_TAGS,
  type AnswerType,
  type TemplateQuestion,
  type TemplateSlot,
} from '../types';

export const DOCX_ACCEPT =
  '.docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document';
export const DOCX_MAX_BYTES = 10 * 1024 * 1024;

/** Question en cours d'édition. `uid` sert à React : la clé technique, elle, peut changer. */
interface DraftQuestion extends TemplateQuestion {
  uid: number;
}

let lastUid = 0;
const withUid = (question: TemplateQuestion): DraftQuestion => ({ ...question, uid: ++lastUid });

interface TemplateVersionDialogProps {
  slot: TemplateSlot;
  /** Doit être stable (useCallback) : la fenêtre reprend le focus quand il change. */
  onClose: () => void;
}

/**
 * Nouvelle version d'un modèle Word et de ses questions (maquette 37). À monter seulement quand
 * la fenêtre est ouverte. Sans nouveau fichier, celui de la version active est gardé.
 */
export function TemplateVersionDialog({ slot, onClose }: TemplateVersionDialogProps) {
  const { documentType, active } = slot;
  const hasQuestions = documentType !== 'PRO';
  const save = useSaveTemplate();
  const [title, setTitle] = useState(active?.title ?? t(`documents.types.${documentType}.name`));
  const [file, setFile] = useState<File | null>(null);
  const [fileProblem, setFileProblem] = useState<string | null>(null);
  // Premier modèle : l'API propose les questions par défaut du type, modifiables ensuite.
  const [questions, setQuestions] = useState<DraftQuestion[] | null>(
    active && hasQuestions ? active.questions.map(withUid) : null,
  );

  const fieldErrors = save.error ? toApiError(save.error).fieldErrors : {};
  const fieldError = (path: string) => fieldErrors[path]?.[0];
  const generalError =
    save.error && Object.keys(fieldErrors).length === 0 ? toApiError(save.error).message : null;
  const missingFile = !active && !file;
  const titleMissing = title.trim() === '';

  function chooseFile(next: File | undefined) {
    save.reset();
    setFileProblem(null);
    setFile(null);
    if (!next) return;
    if (!next.name.toLowerCase().endsWith('.docx')) {
      setFileProblem(t('configuration.templates.fileType'));
    } else if (next.size > DOCX_MAX_BYTES) {
      setFileProblem(t('configuration.templates.fileTooBig'));
    } else {
      setFile(next);
    }
  }

  function edit(next: DraftQuestion[]) {
    save.reset();
    setQuestions(next);
  }

  function change<K extends keyof TemplateQuestion>(
    index: number,
    field: K,
    value: TemplateQuestion[K],
  ) {
    if (!questions) return;
    edit(
      questions.map((question, i) => (i === index ? { ...question, [field]: value } : question)),
    );
  }

  function moveUp(index: number) {
    if (!questions || index === 0) return;
    const next = [...questions];
    const [moved] = next.splice(index, 1);
    if (moved) next.splice(index - 1, 0, moved);
    edit(next);
  }

  function submit() {
    save.mutate(
      {
        documentType,
        title: title.trim(),
        file: file ?? undefined,
        questions: hasQuestions
          ? questions?.map(({ section, key, label, answerType, required }) => ({
              section,
              key,
              label,
              answerType,
              required,
            }))
          : undefined,
      },
      {
        onSuccess: (template) => {
          toast.success(t('configuration.templates.saved', { version: template.version }));
          onClose();
        },
      },
    );
  }

  return (
    <Dialog
      open
      onClose={onClose}
      title={
        active ? t('configuration.templates.newVersion') : t('configuration.templates.importFirst')
      }
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            {t('common.cancel')}
          </Button>
          <Button
            onClick={submit}
            loading={save.isPending}
            disabled={missingFile || titleMissing || fileProblem !== null}
          >
            {t('configuration.templates.import')}
          </Button>
        </>
      }
    >
      <div className="space-y-5">
        <Badge>{t(`documents.types.${documentType}.name`)}</Badge>
        {generalError && <Alert tone="danger">{generalError}</Alert>}

        <Field
          label={t('configuration.templates.title')}
          error={titleMissing ? t('auth.validation.required') : fieldError('title')}
        >
          {(control) => (
            <Input
              value={title}
              maxLength={150}
              onChange={(event) => setTitle(event.target.value)}
              {...control}
            />
          )}
        </Field>
        <Field
          label={t('configuration.templates.file')}
          hint={
            active?.fileName
              ? t('configuration.templates.keepFile', { file: active.fileName })
              : undefined
          }
          error={fileProblem ?? fieldError('fileId')}
          optional={active !== null}
        >
          {(control) => (
            <Input
              type="file"
              accept={DOCX_ACCEPT}
              className={FILE_INPUT_CLASSES}
              onChange={(event) => chooseFile(event.target.files?.[0])}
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

        {hasQuestions && (
          <>
            <div className="space-y-1">
              <h3 className="font-semibold">{t('configuration.templates.questions')}</h3>
              <p className="text-sm text-muted">{t('configuration.templates.questionsHint')}</p>
            </div>
            {fieldError('questions') && <Alert tone="danger">{fieldError('questions')}</Alert>}

            {questions === null ? (
              <Alert>{t('configuration.templates.defaultQuestions')}</Alert>
            ) : (
              <>
                <ol className="space-y-3">
                  {questions.map((question, index) => (
                    <li
                      key={question.uid}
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
                            onClick={() => edit(questions.filter((_, i) => i !== index))}
                            aria-label={t('configuration.templates.remove')}
                            title={t('configuration.templates.remove')}
                          >
                            <Trash2 className="size-4" aria-hidden />
                          </Button>
                        </div>
                      </div>
                      <div className="grid gap-4 sm:grid-cols-2">
                        <Field
                          label={t('configuration.templates.section')}
                          error={fieldError(`questions.${index}.section`)}
                        >
                          {(control) => (
                            <Input
                              value={question.section}
                              maxLength={120}
                              onChange={(event) => change(index, 'section', event.target.value)}
                              {...control}
                            />
                          )}
                        </Field>
                        <Field
                          label={t('configuration.templates.key')}
                          hint={t('configuration.templates.keyHint')}
                          error={fieldError(`questions.${index}.key`)}
                        >
                          {(control) => (
                            <Input
                              value={question.key}
                              maxLength={60}
                              onChange={(event) => change(index, 'key', event.target.value)}
                              {...control}
                            />
                          )}
                        </Field>
                      </div>
                      <Field
                        label={t('configuration.templates.label')}
                        error={fieldError(`questions.${index}.label`)}
                      >
                        {(control) => (
                          <Input
                            value={question.label}
                            maxLength={255}
                            onChange={(event) => change(index, 'label', event.target.value)}
                            {...control}
                          />
                        )}
                      </Field>
                      <div className="grid items-end gap-4 sm:grid-cols-2">
                        <Field label={t('configuration.templates.answer')}>
                          {(control) => (
                            <Select
                              value={question.answerType}
                              onChange={(event) =>
                                change(index, 'answerType', event.target.value as AnswerType)
                              }
                              {...control}
                            >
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
                          checked={question.required}
                          onChange={(event) => change(index, 'required', event.target.checked)}
                          className="pb-3"
                        />
                      </div>
                    </li>
                  ))}
                </ol>

                <Button
                  variant="secondary"
                  fullWidth
                  onClick={() =>
                    edit([
                      ...questions,
                      withUid({
                        section: '',
                        key: '',
                        label: '',
                        answerType: 'long',
                        required: false,
                      }),
                    ])
                  }
                >
                  <Plus className="size-4" aria-hidden />
                  {t('configuration.templates.addQuestion')}
                </Button>
              </>
            )}
          </>
        )}
      </div>
    </Dialog>
  );
}
