import { FileSearch, ScanLine, SearchX, ShieldAlert, ShieldCheck, Upload } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { useSearchParams } from 'react-router-dom';
import { t, type LocaleKey } from '@/locales';
import { errorMessage, toApiError } from '@/shared/api';
import { cn } from '@/shared/lib/cn';
import { formatDate } from '@/shared/lib/format';
import { Alert } from '@/shared/ui/Alert';
import { Badge } from '@/shared/ui/Badge';
import { Button } from '@/shared/ui/Button';
import { Card } from '@/shared/ui/Card';
import { Field } from '@/shared/ui/Field';
import { Input } from '@/shared/ui/Input';
import { Spinner } from '@/shared/ui/Spinner';
import { fileSha256, normaliseCode, useVerification, type Verification } from '../api';

/** Vérification publique d'un document par son code (maquettes 26, 27, 28). `?code=` la lance. */
export function VerificationPage() {
  const [params, setParams] = useSearchParams();
  const submitted = normaliseCode(params.get('code') ?? '');
  const [input, setInput] = useState(submitted ?? params.get('code') ?? '');
  const [formatError, setFormatError] = useState(false);
  const query = useVerification(submitted);

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const code = normaliseCode(input);
    setFormatError(code === null);
    if (code) {
      setInput(code);
      setParams({ code }, { replace: true });
    }
  }

  const error = query.error ? toApiError(query.error) : null;
  const notFound = error?.kind === 'notFound';

  return (
    <div className="space-y-6">
      <header className="space-y-2">
        <p className="text-xs font-bold tracking-[0.2em] text-primary-text uppercase">
          {t('verification.eyebrow')}
        </p>
        <h1 className="text-4xl font-semibold md:text-5xl">{t('verification.title')}</h1>
        <p className="max-w-xl text-muted">{t('verification.description')}</p>
      </header>

      {/* Saisie du code (26) */}
      <Card className="space-y-5">
        <div className="flex items-center gap-3">
          <span className="grid size-10 place-items-center rounded-xl bg-primary-soft text-primary">
            <ScanLine className="size-5" aria-hidden />
          </span>
          <h2 className="text-2xl font-semibold">{t('verification.codeCard')}</h2>
        </div>
        <form onSubmit={handleSubmit} noValidate>
          <Field
            label={t('verification.codeLabel')}
            hint={t('verification.codeHint')}
            error={formatError ? t('verification.codeFormat') : undefined}
          >
            {(control) => (
              <div className="flex flex-col gap-3 sm:flex-row">
                <Input
                  placeholder="XXXX-XXXX"
                  autoComplete="off"
                  spellCheck={false}
                  maxLength={9}
                  value={input}
                  onChange={(event) => setInput(event.target.value)}
                  className="font-mono tracking-[0.25em] uppercase"
                  {...control}
                />
                <Button
                  type="submit"
                  size="lg"
                  className="shrink-0"
                  loading={query.isFetching}
                  disabled={!input.trim()}
                >
                  {t('verification.submit')}
                </Button>
              </div>
            )}
          </Field>
        </form>
      </Card>

      {query.isPending && submitted && (
        <div className="grid place-items-center py-6">
          <Spinner />
        </div>
      )}

      {query.data && <ResultCard key={query.data.code} result={query.data} />}

      {notFound && (
        <Card className="flex flex-col gap-4 sm:flex-row sm:items-start">
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-danger/10 text-danger">
            <SearchX className="size-5" aria-hidden />
          </span>
          <div className="space-y-1">
            <h2 className="text-2xl font-semibold">{t('verification.notFoundTitle')}</h2>
            <p className="text-muted">{t('verification.notFoundDescription')}</p>
          </div>
        </Card>
      )}
      {error && !notFound && <Alert tone="danger">{errorMessage(query.error)}</Alert>}
    </div>
  );
}

type FileCheck = { name: string; match: boolean } | { name: string; failed: true } | null;

/** Résultat d'un code reconnu (27) ou d'une version remplacée (28), avec comparaison du fichier. */
function ResultCard({ result }: { result: Verification }) {
  const { replaced } = result;
  const [file, setFile] = useState<FileCheck>(null);

  async function compare(selected: File | undefined) {
    if (!selected) return;
    try {
      setFile({ name: selected.name, match: (await fileSha256(selected)) === result.sha256 });
    } catch {
      // crypto.subtle n'existe que sur une page sécurisée (HTTPS ou localhost).
      setFile({ name: selected.name, failed: true });
    }
  }

  const rows: { labelKey: LocaleKey; value: string; mono?: boolean }[] = [
    { labelKey: 'verification.fields.organisation', value: result.organisation },
    {
      labelKey: 'verification.fields.type',
      value: t(`documents.types.${result.documentType}.name`),
    },
    { labelKey: 'verification.fields.reference', value: result.reference, mono: true },
    { labelKey: 'verification.fields.signatory', value: result.signerName },
    { labelKey: 'verification.fields.role', value: result.signerRole },
    { labelKey: 'verification.fields.signedAt', value: formatDate(result.signedAt) },
    { labelKey: 'verification.fields.version', value: `v${result.version}` },
    { labelKey: 'verification.fields.fingerprint', value: result.sha256, mono: true },
  ];

  return (
    <Card className="space-y-6">
      <div className="flex items-start gap-3">
        <span
          className={cn(
            'grid size-10 shrink-0 place-items-center rounded-xl',
            replaced ? 'bg-warning/10 text-warning' : 'bg-primary-soft text-primary',
          )}
        >
          {replaced ? (
            <ShieldAlert className="size-5" aria-hidden />
          ) : (
            <ShieldCheck className="size-5" aria-hidden />
          )}
        </span>
        <div className="min-w-0 space-y-1">
          <p className="font-mono text-xs font-bold tracking-[0.15em] text-primary-text">
            {result.code}
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-2xl font-semibold">
              {t(replaced ? 'verification.replaced' : 'verification.found')}
            </h2>
            <Badge tone={replaced ? 'warning' : 'success'} dot>
              {t(replaced ? 'verification.replacedBadge' : 'verification.foundBadge')}
            </Badge>
          </div>
        </div>
      </div>

      {replaced && (
        <Alert tone="warning">
          {t('verification.replacedNotice')}{' '}
          {t('verification.latestVersion', { version: result.latestVersion })}
        </Alert>
      )}

      <dl className="divide-y divide-border border-y border-border">
        {rows.map(({ labelKey, value, mono }) => (
          <div key={labelKey} className="grid gap-1 py-3 sm:grid-cols-[12rem_1fr] sm:gap-4">
            <dt className="text-sm text-muted">{t(labelKey)}</dt>
            <dd className={cn('min-w-0 font-semibold', mono && 'font-mono text-sm break-all')}>
              {value}
            </dd>
          </div>
        ))}
      </dl>

      <Alert tone="info">{t('verification.scope')}</Alert>

      {/* Comparaison d'un fichier Word (VER-03) : l'empreinte est calculée ici. */}
      <div className="space-y-3">
        <div className="space-y-1">
          <h3 className="flex items-center gap-2 text-base font-semibold">
            <FileSearch className="size-4 text-primary-text" aria-hidden />
            {t('verification.fileTitle')}
          </h3>
          <p className="text-sm text-muted">{t('verification.fileHint')}</p>
        </div>
        <label className="flex cursor-pointer items-center gap-3 rounded-xl border border-dashed border-border bg-input px-4 py-4 text-sm transition hover:border-primary">
          <Upload className="size-4 shrink-0 text-muted" aria-hidden />
          <span className="min-w-0 truncate font-semibold">
            {file?.name ?? t('verification.fileChoose')}
          </span>
          <input
            type="file"
            accept=".docx"
            className="sr-only"
            onChange={(event) => void compare(event.target.files?.[0])}
          />
        </label>
        {file && 'match' in file && (
          <Alert tone={file.match ? 'success' : 'danger'}>
            {t(file.match ? 'verification.fileMatch' : 'verification.fileMismatch')}
          </Alert>
        )}
        {file && 'failed' in file && (
          <Alert tone="danger">{t('verification.fileUnavailable')}</Alert>
        )}
      </div>
    </Card>
  );
}
