import { Download, RotateCcw, Trash2, Upload } from 'lucide-react';
import { useRef, useState } from 'react';
import { toast } from 'sonner';
import { t } from '@/locales';
import { errorMessage, toApiError } from '@/shared/api';
import { DOCUMENT_TYPE_CODES, type DocumentType } from '@/shared/domain';
import { formatDate } from '@/shared/lib/format';
import { Alert } from '@/shared/ui/Alert';
import { Badge } from '@/shared/ui/Badge';
import { Button } from '@/shared/ui/Button';
import { Card } from '@/shared/ui/Card';
import { Dialog } from '@/shared/ui/Dialog';
import { DOCUMENT_TYPE_ICONS } from '@/shared/ui/documentTypes';
import { PageHeader } from '@/shared/ui/PageHeader';
import { QueryState } from '@/shared/ui/QueryState';
import {
  downloadModel,
  useActivateModel,
  useDeleteModel,
  useGeneralModels,
  useUploadModel,
} from '../api';
import type { GeneralModel } from '../types';

const YAML_MAX_BYTES = 200 * 1024;

/**
 * Modèles généraux (Super Admin) : un fichier YAML par type de document, commun à toutes les
 * organisations. Il fixe le questionnaire et les rubriques ; chaque organisation garde son
 * gabarit Word. Une nouvelle version ne change pas les documents déjà créés.
 */
export function ModelsPage() {
  const upload = useUploadModel();
  const input = useRef<HTMLInputElement>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<GeneralModel | null>(null);

  function choose(file: File | undefined) {
    upload.reset();
    setProblem(null);
    if (input.current) input.current.value = '';
    if (!file) return;
    if (!/\.ya?ml$/i.test(file.name)) {
      setProblem(t('platform.models.fileType'));
    } else if (file.size > YAML_MAX_BYTES) {
      setProblem(t('platform.models.fileTooBig'));
    } else {
      upload.mutate(file, {
        onSuccess: (model) => {
          toast.success(
            t('platform.models.published', {
              type: t(`documents.types.${model.documentType}.name`),
              version: model.version,
            }),
          );
        },
      });
    }
  }

  const uploadError = problem ?? (upload.error ? errorMessage(upload.error) : null);

  return (
    <div className="space-y-6">
      <PageHeader
        title={t('pages.models')}
        description={t('platform.models.description')}
        actions={
          <>
            <input
              ref={input}
              type="file"
              accept=".yaml,.yml,application/yaml,text/yaml"
              className="sr-only"
              tabIndex={-1}
              aria-hidden
              onChange={(event) => choose(event.target.files?.[0])}
            />
            <Button loading={upload.isPending} onClick={() => input.current?.click()}>
              <Upload className="size-4" aria-hidden />
              {t('platform.models.upload')}
            </Button>
          </>
        }
      />

      {uploadError && (
        <Alert tone="danger" title={t('platform.models.invalidTitle')}>
          {uploadError}
        </Alert>
      )}
      <p className="text-sm text-muted">{t('platform.models.hint')}</p>

      <QueryState query={useGeneralModels()}>
        {(models) => (
          <div className="grid gap-4 lg:grid-cols-2">
            {DOCUMENT_TYPE_CODES.map((type) => (
              <ModelCard
                key={type}
                type={type}
                versions={models.filter((model) => model.documentType === type)}
                onDelete={setDeleting}
              />
            ))}
          </div>
        )}
      </QueryState>

      {deleting && <DeleteDialog model={deleting} onClose={() => setDeleting(null)} />}
    </div>
  );
}

interface ModelCardProps {
  type: DocumentType;
  /** Toutes les versions du type, de la plus récente à la plus ancienne. */
  versions: GeneralModel[];
  onDelete: (model: GeneralModel) => void;
}

function ModelCard({ type, versions, onDelete }: ModelCardProps) {
  const activate = useActivateModel();
  const Icon = DOCUMENT_TYPE_ICONS[type];
  const active = versions.find((model) => model.isActive);

  function restore(model: GeneralModel) {
    activate.mutate(model.id, {
      onSuccess: () => toast.success(t('platform.models.activated', { version: model.version })),
      onError: (error) => toast.error(errorMessage(error)),
    });
  }

  function download(model: GeneralModel) {
    downloadModel(model).catch((error: unknown) => toast.error(errorMessage(error)));
  }

  return (
    <Card className="space-y-4">
      <div className="flex items-start gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-lg border border-primary/30 bg-primary-soft text-primary-text">
          <Icon className="size-5" aria-hidden />
        </span>
        <div className="min-w-0 space-y-1">
          <p className="text-xs font-bold tracking-[0.2em] text-muted">{type}</p>
          <h2 className="text-xl font-semibold break-words">
            {active?.title ?? t(`documents.types.${type}.name`)}
          </h2>
        </div>
      </div>

      {active ? (
        <div className="flex flex-wrap gap-2">
          <Badge tone="success" dot>
            {t('platform.models.active', { version: active.version })}
          </Badge>
          <Badge>
            {type === 'PRO'
              ? t('platform.models.fields', { count: active.questions })
              : t('platform.models.counts', {
                  sections: active.sections,
                  questions: active.questions,
                })}
          </Badge>
        </div>
      ) : (
        <Alert tone="warning">{t('platform.models.missing')}</Alert>
      )}

      {versions.length > 0 && (
        <ul className="divide-y divide-border rounded-xl border border-border">
          {versions.map((model) => (
            <li
              key={model.id}
              className="flex flex-col gap-2 p-3 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="min-w-0">
                <p className="font-semibold">
                  {t('platform.models.version', { version: model.version })}
                  {model.isActive && (
                    <span className="ml-2 text-sm font-normal text-muted">
                      {t('platform.models.inService')}
                    </span>
                  )}
                </p>
                <p className="truncate text-sm text-muted">
                  {model.fileName} · {formatDate(model.createdAt)}
                  {model.inUse && ` · ${t('platform.models.inUse')}`}
                </p>
              </div>
              <div className="flex shrink-0 gap-2">
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => download(model)}
                  aria-label={t('platform.models.download', { version: model.version })}
                  title={t('platform.models.download', { version: model.version })}
                >
                  <Download className="size-4" aria-hidden />
                </Button>
                {!model.isActive && (
                  <Button
                    variant="secondary"
                    size="sm"
                    loading={activate.isPending && activate.variables === model.id}
                    onClick={() => restore(model)}
                    aria-label={t('platform.models.activate', { version: model.version })}
                    title={t('platform.models.activate', { version: model.version })}
                  >
                    <RotateCcw className="size-4" aria-hidden />
                  </Button>
                )}
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={model.inUse}
                  onClick={() => onDelete(model)}
                  aria-label={t('platform.models.delete', { version: model.version })}
                  title={
                    model.inUse
                      ? t('platform.models.inUseHint')
                      : t('platform.models.delete', { version: model.version })
                  }
                >
                  <Trash2 className="size-4" aria-hidden />
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

function DeleteDialog({ model, onClose }: { model: GeneralModel; onClose: () => void }) {
  const remove = useDeleteModel();
  const error = remove.error ? toApiError(remove.error) : null;

  function confirm() {
    remove.mutate(model.id, {
      onSuccess: () => {
        toast.success(t('platform.models.deleted', { version: model.version }));
        onClose();
      },
    });
  }

  return (
    <Dialog
      open
      onClose={onClose}
      title={t('platform.models.deleteTitle', {
        type: t(`documents.types.${model.documentType}.name`),
        version: model.version,
      })}
      description={
        model.isActive ? t('platform.models.deleteActive') : t('platform.models.deleteDescription')
      }
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            {t('common.cancel')}
          </Button>
          <Button variant="danger" loading={remove.isPending} onClick={confirm}>
            {t('platform.models.deleteConfirm')}
          </Button>
        </>
      }
    >
      {error && <Alert tone="danger">{error.message}</Alert>}
    </Dialog>
  );
}
