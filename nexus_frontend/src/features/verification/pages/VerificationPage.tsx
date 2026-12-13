import { FileSearch, ScanLine, SearchX, ShieldAlert, ShieldCheck, Upload } from 'lucide-react';
import type { FormEvent } from 'react';
import { t, type LocaleKey } from '@/locales';
import { useDemoState } from '@/shared/hooks/useDemoState';
import { cn } from '@/shared/lib/cn';
import { Alert } from '@/shared/ui/Alert';
import { Badge } from '@/shared/ui/Badge';
import { Button } from '@/shared/ui/Button';
import { Card } from '@/shared/ui/Card';
import { DemoStateBar } from '@/shared/ui/DemoStateBar';
import { Field } from '@/shared/ui/Field';
import { Input } from '@/shared/ui/Input';

const STATES = ['input', 'found', 'fileMatch', 'fileMismatch', 'replaced', 'notFound'] as const;
type State = (typeof STATES)[number];

/** Données de démo : viendront de l'API (VER-02 du document 03). Jamais le contenu du document. */
const DEMO_RESULT: { labelKey: LocaleKey; value: string; mono?: boolean }[] = [
  { labelKey: 'verification.fields.organisation', value: 'Atelier Sillage' },
  { labelKey: 'verification.fields.type', value: 'Document de projet' },
  { labelKey: 'verification.fields.reference', value: 'SILLAGE-DPJ-2026-2026-014', mono: true },
  { labelKey: 'verification.fields.signatory', value: 'Lina Moreau' },
  { labelKey: 'verification.fields.role', value: 'Directrice de projet' },
  { labelKey: 'verification.fields.signedAt', value: '18 novembre 2026' },
  { labelKey: 'verification.fields.version', value: 'v1' },
  {
    labelKey: 'verification.fields.fingerprint',
    value: '835ebf4a861d8253e6f809846ef741559cb5d6520c977e3f75eebf21ba6eac40',
    mono: true,
  },
];

const DEMO_CODE = '7KQ2-M9XA';

/** Vérification publique d'un document par son code (maquette 26, 27, 28). */
export function VerificationPage() {
  const [state, setState] = useDemoState(STATES, 'input');
  const hasResult = state !== 'input' && state !== 'notFound';

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setState('found'); // Démo : tout code est « reconnu ».
  }

  return (
    <div className="space-y-6">
      <DemoStateBar
        value={state}
        onChange={setState}
        options={STATES.map((value) => ({ value, label: t(`demo.state.${value}`) }))}
      />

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
          <Field label={t('verification.codeLabel')} hint={t('verification.codeHint')}>
            {(control) => (
              <div className="flex flex-col gap-3 sm:flex-row">
                <Input
                  placeholder="XXXX-XXXX"
                  autoComplete="off"
                  spellCheck={false}
                  maxLength={9}
                  defaultValue={state === 'input' ? '' : DEMO_CODE}
                  className="font-mono tracking-[0.25em] uppercase"
                  {...control}
                />
                <Button type="submit" size="lg" className="shrink-0">
                  {t('verification.submit')}
                </Button>
              </div>
            )}
          </Field>
        </form>
      </Card>

      {hasResult && <ResultCard state={state} onFileSelected={() => setState('fileMatch')} />}

      {state === 'notFound' && (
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
    </div>
  );
}

/** Résultat d'un code reconnu (27) ou d'une version remplacée (28), avec comparaison du fichier. */
function ResultCard({ state, onFileSelected }: { state: State; onFileSelected: () => void }) {
  const replaced = state === 'replaced';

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
            {DEMO_CODE}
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

      {replaced && <Alert tone="warning">{t('verification.replacedNotice')}</Alert>}

      <dl className="divide-y divide-border border-y border-border">
        {DEMO_RESULT.map(({ labelKey, value, mono }) => (
          <div key={labelKey} className="grid gap-1 py-3 sm:grid-cols-[12rem_1fr] sm:gap-4">
            <dt className="text-sm text-muted">{t(labelKey)}</dt>
            <dd className={cn('font-semibold', mono && 'font-mono text-sm break-all')}>{value}</dd>
          </div>
        ))}
      </dl>

      <Alert tone="info">{t('verification.scope')}</Alert>

      {/* Comparaison d'un fichier Word (VER-03) */}
      <div className="space-y-3">
        <div className="space-y-1">
          <h3 className="flex items-center gap-2 text-base font-semibold">
            <FileSearch className="size-4 text-primary-text" aria-hidden />
            {t('verification.fileTitle')}
          </h3>
          <p className="text-sm text-muted">{t('verification.fileHint')}</p>
        </div>
        <label className="flex cursor-pointer items-center gap-3 rounded-xl border border-dashed border-border bg-input px-4 py-4 text-sm transition hover:border-primary">
          <Upload className="size-4 text-muted" aria-hidden />
          <span className="font-semibold">
            {state === 'fileMatch' || state === 'fileMismatch'
              ? 'Jardins-ouverts-v1.docx'
              : '.docx'}
          </span>
          <input
            type="file"
            accept=".docx"
            className="sr-only"
            onChange={(event) => event.target.files?.length && onFileSelected()}
          />
        </label>
        {state === 'fileMatch' && <Alert tone="success">{t('verification.fileMatch')}</Alert>}
        {state === 'fileMismatch' && <Alert tone="danger">{t('verification.fileMismatch')}</Alert>}
      </div>
    </Card>
  );
}
