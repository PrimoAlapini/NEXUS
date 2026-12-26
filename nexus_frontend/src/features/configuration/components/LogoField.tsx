import { ImageOff, Trash2, Upload } from 'lucide-react';
import { useId, useRef, useState } from 'react';
import { t } from '@/locales';
import { errorMessage } from '@/shared/api';
import { Alert } from '@/shared/ui/Alert';
import { Button } from '@/shared/ui/Button';
import { Field } from '@/shared/ui/Field';
import { Input } from '@/shared/ui/Input';
import { logoSource, useLogo } from '../api';
import { FILE_INPUT_CLASSES } from '../fileInput';
import type { OrganisationSettings } from '../types';

const MAX_BYTES = 512 * 1024;
const ACCEPTED = ['image/png', 'image/jpeg', 'image/webp'];

/** Logo de l'organisation : aperçu, envoi immédiat et retrait. */
export function LogoField({ organisation }: { organisation: OrganisationSettings }) {
  const { upload, remove } = useLogo();
  const input = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const previewId = useId();
  const error = upload.error ?? remove.error;

  function choose(next: File | undefined) {
    upload.reset();
    remove.reset();
    setFile(null);
    setProblem(null);
    if (!next) return;
    if (!ACCEPTED.includes(next.type)) setProblem(t('configuration.identity.logoType'));
    else if (next.size > MAX_BYTES) setProblem(t('configuration.identity.logoTooBig'));
    else setFile(next);
  }

  function send() {
    if (!file) return;
    upload.mutate(file, {
      onSuccess: () => {
        setFile(null);
        if (input.current) input.current.value = '';
      },
    });
  }

  return (
    <div className="space-y-4">
      <div
        id={previewId}
        className="grid h-28 place-items-center rounded-xl border border-dashed border-border bg-surface-raised p-3"
      >
        {organisation.logoUrl ? (
          <img
            src={logoSource(organisation.logoUrl)}
            alt={t('configuration.identity.logoAlt', { organisation: organisation.name })}
            className="max-h-full max-w-full object-contain"
          />
        ) : (
          <span className="flex items-center gap-2 text-sm text-muted">
            <ImageOff className="size-4" aria-hidden />
            {t('configuration.identity.noLogo')}
          </span>
        )}
      </div>
      <Field
        label={t('configuration.identity.logoFile')}
        hint={t('configuration.identity.logoHint')}
        error={problem ?? undefined}
      >
        {(control) => (
          <Input
            ref={input}
            type="file"
            accept={ACCEPTED.join(',')}
            className={FILE_INPUT_CLASSES}
            onChange={(event) => choose(event.target.files?.[0])}
            {...control}
          />
        )}
      </Field>
      {error && <Alert tone="danger">{errorMessage(error)}</Alert>}
      {upload.isSuccess && <Alert tone="success">{t('configuration.identity.logoSaved')}</Alert>}
      <div className="flex flex-wrap gap-2">
        <Button variant="secondary" onClick={send} disabled={!file} loading={upload.isPending}>
          <Upload className="size-4" aria-hidden />
          {t('configuration.identity.logoSend')}
        </Button>
        {organisation.logoUrl && (
          <Button variant="ghost" onClick={() => remove.mutate()} loading={remove.isPending}>
            <Trash2 className="size-4" aria-hidden />
            {t('configuration.identity.logoRemove')}
          </Button>
        )}
      </div>
    </div>
  );
}
