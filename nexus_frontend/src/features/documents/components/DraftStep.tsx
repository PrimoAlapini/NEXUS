import { AlertTriangle, ArrowRight, Check, FileText, Loader2, Lock, PenLine } from 'lucide-react';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { t } from '@/locales';
import { errorMessage } from '@/shared/api';
import { Alert } from '@/shared/ui/Alert';
import { Badge } from '@/shared/ui/Badge';
import { Button } from '@/shared/ui/Button';
import { Card } from '@/shared/ui/Card';
import { Dialog } from '@/shared/ui/Dialog';
import { useSaveSections, useValidateDraft } from '../api';
import { countToComplete, type DocumentDetail } from '../types';
import { PaperTable } from './DocumentPaper';

/** Délai sans frappe avant l'enregistrement automatique. */
const SAVE_DELAY = 800;

interface DraftStepProps {
  document: DocumentDetail;
  /** Revenir au questionnaire : les parties corrigées seront gardées. */
  onEditAnswers: () => void;
}

/**
 * Relecture du brouillon (maquette 12, note « Update pour la maquette » §3).
 * Un seul texte brut, lu de haut en bas : titres I, II, III verrouillés, texte rédigé par l'IA et
 * librement modifiable ; les tableaux, recopiés des réponses, se corrigent dans le questionnaire.
 * Chaque correction s'enregistre seule. « Valider le brouillon » ouvre la confirmation (maquette 13).
 */
export function DraftStep({ document, onEditAnswers }: DraftStepProps) {
  const [bodies, setBodies] = useState<Record<number, string>>(() =>
    Object.fromEntries(document.sections.map((section) => [section.position, section.body])),
  );
  const [dirty, setDirty] = useState<ReadonlySet<number>>(new Set());
  const [confirming, setConfirming] = useState(false);
  const save = useSaveSections(document.id);
  const validate = useValidateDraft(document.id);
  const mentions = countToComplete(Object.values(bodies));

  const flush = useCallback(async () => {
    if (dirty.size === 0) return;
    const sent = [...dirty];
    setDirty(new Set());
    try {
      await save.mutateAsync(sent.map((position) => ({ position, body: bodies[position] ?? '' })));
    } catch (error) {
      // Rien n'est perdu : les parties repartiront au prochain enregistrement.
      setDirty((current) => new Set([...current, ...sent]));
      throw error;
    }
  }, [bodies, dirty, save]);

  // Enregistrement automatique après une pause dans la frappe.
  useEffect(() => {
    if (dirty.size === 0 || save.isPending) return;
    const timer = window.setTimeout(() => void flush().catch(() => undefined), SAVE_DELAY);
    return () => window.clearTimeout(timer);
  }, [dirty, flush, save.isPending]);

  function updateText(position: number, text: string) {
    setBodies((current) => ({ ...current, [position]: text }));
    setDirty((current) => new Set(current).add(position));
  }

  async function openConfirmation() {
    try {
      await flush();
      setConfirming(true);
    } catch {
      // L'erreur d'enregistrement est déjà affichée.
    }
  }

  const closeConfirmation = useCallback(() => setConfirming(false), []);

  const status = save.isPending
    ? { tone: 'neutral' as const, icon: Loader2, label: t('documents.draft.saving') }
    : save.isError && dirty.size > 0
      ? { tone: 'danger' as const, icon: AlertTriangle, label: t('documents.draft.saveFailed') }
      : dirty.size > 0
        ? { tone: 'neutral' as const, icon: PenLine, label: t('documents.draft.unsaved') }
        : { tone: 'success' as const, icon: Check, label: t('documents.draft.saved') };

  return (
    <div className="grid items-start gap-4 lg:grid-cols-[15rem_minmax(0,1fr)]">
      {/* Plan du document : raccourcis vers chaque partie */}
      <Card className="space-y-3 p-4 md:p-4 lg:sticky lg:top-20">
        <div className="flex items-center gap-3">
          <span className="grid size-9 shrink-0 place-items-center rounded-lg border border-primary/30 bg-primary-soft text-primary-text">
            <FileText className="size-4" aria-hidden />
          </span>
          <div>
            <h2 className="font-sans text-base font-semibold">{t('documents.draft.plan')}</h2>
            <p className="text-xs text-muted">{t('documents.draft.planHint')}</p>
          </div>
        </div>
        <ol className="space-y-1.5">
          {document.sections.map((section) => (
            <li key={section.position}>
              <a
                href={`#draft-section-${section.position}`}
                className="flex items-center gap-2 rounded-lg bg-surface-raised px-3 py-2 text-sm text-foreground transition hover:bg-primary-soft"
              >
                <Lock className="size-3 shrink-0 text-muted" aria-hidden />
                <span className="truncate">{section.title}</span>
              </a>
            </li>
          ))}
        </ol>
        <Button variant="secondary" size="sm" fullWidth onClick={onEditAnswers}>
          {t('documents.draft.editAnswers')}
        </Button>
      </Card>

      {/* Le brouillon : un seul document continu */}
      <Card className="space-y-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <h2 className="text-2xl font-semibold">{t('documents.draft.title')}</h2>
            <p className="text-sm text-muted">{t('documents.draft.hint')}</p>
          </div>
          <Badge tone={status.tone} className="self-start" aria-live="polite">
            <status.icon
              className={status.icon === Loader2 ? 'size-3 animate-spin' : 'size-3'}
              aria-hidden
            />
            {status.label}
          </Badge>
        </div>

        {mentions > 0 && (
          <p
            className="flex items-center gap-2 rounded-xl border border-warning/40 bg-warning/10 px-4 py-3 text-sm font-semibold text-warning"
            aria-live="polite"
          >
            <AlertTriangle className="size-4 shrink-0" aria-hidden />
            {t('documents.draft.mentions', { count: mentions })}
          </p>
        )}

        {save.isError && dirty.size > 0 && <Alert tone="danger">{errorMessage(save.error)}</Alert>}

        <article className="rounded-xl border border-border bg-input px-4 py-5 text-foreground md:px-8 md:py-7">
          {document.sections.map((section) => (
            <section
              key={section.position}
              id={`draft-section-${section.position}`}
              className="scroll-mt-24 not-first:mt-6"
            >
              {/* Titre verrouillé : il sert à replacer la partie dans le modèle Word. */}
              <h3
                id={`draft-title-${section.position}`}
                className="flex items-center gap-2 font-sans text-base font-bold tracking-wide uppercase select-none"
              >
                {section.title}
                <Lock className="size-3 text-muted" aria-label={t('documents.draft.lockedTitle')} />
              </h3>
              {section.style === 'list' && (
                <p className="mt-1 text-xs text-muted">{t('documents.draft.listHint')}</p>
              )}
              <DraftText
                value={bodies[section.position] ?? ''}
                onChange={(text) => updateText(section.position, text)}
                labelledBy={`draft-title-${section.position}`}
              />
              {section.tables.length > 0 && (
                <div className="mt-3 space-y-2">
                  {section.tables.map((table, index) => (
                    <PaperTable key={index} table={table} />
                  ))}
                  <p className="text-xs text-muted">{t('documents.draft.tablesHint')}</p>
                </div>
              )}
            </section>
          ))}
        </article>

        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button onClick={() => void openConfirmation()} loading={save.isPending && !confirming}>
            {t('documents.draft.submit')}
            <ArrowRight className="size-4" aria-hidden />
          </Button>
        </div>
      </Card>

      <Dialog
        open={confirming}
        onClose={closeConfirmation}
        title={t('documents.draft.confirmTitle')}
        description={t('documents.draft.confirmDescription')}
        footer={
          <>
            <Button variant="secondary" onClick={closeConfirmation}>
              {t('common.cancel')}
            </Button>
            <Button
              loading={validate.isPending}
              onClick={() => validate.mutate(undefined, { onSuccess: closeConfirmation })}
            >
              {t('documents.draft.confirm')}
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          {mentions > 0 && (
            <p className="flex items-center gap-2 rounded-xl border border-warning/40 bg-warning/10 px-4 py-3 text-sm text-warning">
              <AlertTriangle className="size-4 shrink-0" aria-hidden />
              {t('documents.draft.confirmMentions', { count: mentions })}
            </p>
          )}
          {validate.error && <Alert tone="danger">{errorMessage(validate.error)}</Alert>}
        </div>
      </Dialog>
    </div>
  );
}

/**
 * Texte d'une partie, sans cadre : il s'agrandit avec son contenu pour que le brouillon
 * se lise comme un seul document (pas de défilement à l'intérieur d'un champ).
 */
function DraftText({
  value,
  onChange,
  labelledBy,
}: {
  value: string;
  onChange: (value: string) => void;
  labelledBy: string;
}) {
  const ref = useRef<HTMLTextAreaElement>(null);

  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return;
    const resize = () => {
      element.style.height = 'auto';
      element.style.height = `${element.scrollHeight}px`;
    };
    resize();
    // La largeur change (rotation, fenêtre) : la hauteur aussi.
    window.addEventListener('resize', resize);
    return () => window.removeEventListener('resize', resize);
  }, [value]);

  return (
    <textarea
      ref={ref}
      rows={1}
      value={value}
      maxLength={20000}
      onChange={(event) => onChange(event.target.value)}
      aria-labelledby={labelledBy}
      spellCheck
      className="-mx-1 mt-2 block w-full resize-none overflow-hidden rounded-md border-0 bg-transparent px-1 py-1 text-[0.95rem] leading-relaxed text-foreground focus:bg-surface-raised focus:outline-2 focus:outline-ring/40"
    />
  );
}
