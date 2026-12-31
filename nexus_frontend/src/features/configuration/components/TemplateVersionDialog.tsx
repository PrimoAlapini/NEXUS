import { useState } from 'react';
import { toast } from 'sonner';
import { t } from '@/locales';
import { toApiError } from '@/shared/api';
import { Alert } from '@/shared/ui/Alert';
import { Badge } from '@/shared/ui/Badge';
import { Button } from '@/shared/ui/Button';
import { Dialog } from '@/shared/ui/Dialog';
import { Field } from '@/shared/ui/Field';
import { Input } from '@/shared/ui/Input';
import { useSaveTemplate } from '../api';
import { FILE_INPUT_CLASSES } from '../fileInput';
import { TEMPLATE_TAGS, type TemplateSlot } from '../types';

export const DOCX_ACCEPT =
  '.docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document';
export const DOCX_MAX_BYTES = 10 * 1024 * 1024;

interface TemplateVersionDialogProps {
  slot: TemplateSlot;
  /** Doit être stable (useCallback) : la fenêtre reprend le focus quand il change. */
  onClose: () => void;
}

/**
 * Nouvelle version du gabarit d'un type : le Word de sortie propre à l'organisation (maquette 37).
 * Le questionnaire et les rubriques viennent du modèle général, géré par l'administrateur de
 * NEXUS. À monter seulement quand la fenêtre est ouverte. Sans nouveau fichier, celui de la
 * version active est gardé.
 */
export function TemplateVersionDialog({ slot, onClose }: TemplateVersionDialogProps) {
  const { documentType, active } = slot;
  const save = useSaveTemplate();
  const [title, setTitle] = useState(active?.title ?? t(`documents.types.${documentType}.name`));
  const [file, setFile] = useState<File | null>(null);
  const [fileProblem, setFileProblem] = useState<string | null>(null);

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

  function submit() {
    save.mutate(
      { documentType, title: title.trim(), file: file ?? undefined },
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
        <Alert>
          {documentType === 'PRO'
            ? t('configuration.templates.proxyTags')
            : t('configuration.templates.blockTags')}
        </Alert>
        <p className="text-sm text-muted">{t('configuration.templates.modelNotice')}</p>
      </div>
    </Dialog>
  );
}
