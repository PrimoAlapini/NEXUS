import { useState } from 'react';
import { t } from '@/locales';
import { errorMessage } from '@/shared/api';
import { Alert } from '@/shared/ui/Alert';
import { Button } from '@/shared/ui/Button';
import { Dialog } from '@/shared/ui/Dialog';
import { Field } from '@/shared/ui/Field';
import { Input } from '@/shared/ui/Input';
import type { PlatformOrganisation } from '../types';

/** Fenêtres à monter seulement quand elles sont ouvertes : leur saisie repart ainsi de zéro. */
interface ConfirmProps {
  organisation: PlatformOrganisation;
  /** Doit être stable (useCallback) : `Dialog` reprend le focus quand cette fonction change. */
  onClose: () => void;
  onConfirm: () => void;
  loading: boolean;
  error: unknown;
}

export function DisableDialog({ organisation, onClose, onConfirm, loading, error }: ConfirmProps) {
  return (
    <Dialog
      open
      onClose={onClose}
      title={t('platform.disable.title', { name: organisation.name })}
      description={t('platform.disable.description')}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            {t('common.cancel')}
          </Button>
          <Button variant="danger" onClick={onConfirm} loading={loading}>
            {t('platform.disable.confirm')}
          </Button>
        </>
      }
    >
      {error != null && <Alert tone="danger">{errorMessage(error)}</Alert>}
    </Dialog>
  );
}

/** Suppression : il faut recopier le code de l'organisation. */
export function DeleteDialog({ organisation, onClose, onConfirm, loading, error }: ConfirmProps) {
  const [typed, setTyped] = useState('');
  const matches = typed.trim().toUpperCase() === organisation.code;

  return (
    <Dialog
      open
      onClose={onClose}
      title={t('platform.delete.title', { name: organisation.name })}
      description={t('platform.delete.description')}
    >
      <form
        className="space-y-4"
        onSubmit={(event) => {
          event.preventDefault();
          if (matches && !loading) onConfirm();
        }}
      >
        {error != null && <Alert tone="danger">{errorMessage(error)}</Alert>}
        <Field label={t('platform.delete.typeCode', { code: organisation.code })}>
          {(control) => (
            <Input
              autoComplete="off"
              className="uppercase"
              value={typed}
              onChange={(event) => setTyped(event.target.value)}
              {...control}
            />
          )}
        </Field>
        <div className="flex flex-col-reverse gap-2 border-t border-border pt-4 sm:flex-row sm:justify-end">
          <Button variant="ghost" onClick={onClose}>
            {t('common.cancel')}
          </Button>
          <Button type="submit" variant="danger" disabled={!matches} loading={loading}>
            {t('platform.delete.confirm')}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
