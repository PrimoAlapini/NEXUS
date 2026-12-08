import { ArrowLeft, Download, FileSearch, FilePlus2, PenLine, PenSquare } from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { t } from '@/locales';
import { ROUTES, signDocumentPath } from '@/shared/config/routes';
import { DEMO_ORGANISATION, useDemoProfile } from '@/shared/demo';
import type { DocumentStatus } from '@/shared/domain';
import { useDemoState } from '@/shared/hooks/useDemoState';
import { formatDate } from '@/shared/lib/format';
import { Alert } from '@/shared/ui/Alert';
import { Button } from '@/shared/ui/Button';
import { DemoStateBar } from '@/shared/ui/DemoStateBar';
import { EmptyState } from '@/shared/ui/EmptyState';
import { buttonClasses } from '@/shared/ui/styles';
import { DocumentHeader } from '../components/DocumentHeader';
import { DocumentPaper } from '../components/DocumentPaper';
import { DraftStep } from '../components/DraftStep';
import { QuestionnaireStep } from '../components/QuestionnaireStep';
import { SignatureReceipt } from '../components/SignatureReceipt';
import { VersionHistory } from '../components/VersionHistory';
import {
  DEMO_CORRECTION_MESSAGE,
  DEMO_RECEIPT,
  DEMO_SECTIONS,
  findDemoDocument,
  type DocumentSummary,
} from '../demo';

/** Étapes de la vie d'un document, vues par son auteur. */
const STATES = ['questionnaire', 'draft', 'ready', 'submitted', 'toCorrect', 'archived'] as const;
type DocumentState = (typeof STATES)[number];

/** Badge affiché pour chaque étape (le questionnaire est encore un brouillon). */
const STATUS_OF: Record<DocumentState, DocumentStatus> = {
  questionnaire: 'draft',
  draft: 'draft',
  ready: 'ready',
  submitted: 'submitted',
  toCorrect: 'toCorrect',
  archived: 'archived',
};

/** Page d'un document (maquettes 11 à 16, 21). Son contenu suit l'étape en cours. */
export function DocumentPage() {
  const document = findDemoDocument(useParams().id);

  if (!document) {
    return (
      <EmptyState
        icon={FileSearch}
        title={t('documents.page.notFoundTitle')}
        description={t('documents.page.notFoundDescription')}
        action={
          <Link to={ROUTES.documents} className={buttonClasses({ variant: 'secondary' })}>
            <ArrowLeft className="size-4" aria-hidden />
            {t('documents.page.backToList')}
          </Link>
        }
      />
    );
  }

  return <DocumentView key={document.id} document={document} />;
}

function DocumentView({ document }: { document: DocumentSummary }) {
  const { user } = useDemoProfile();
  const organisationName = (user.organisation ?? DEMO_ORGANISATION).name;
  // Démo : l'étape affichée part du statut du document et se change avec l'aperçu.
  const [state, setState] = useDemoState(STATES, document.status);
  const signed = state === 'submitted' || state === 'toCorrect' || state === 'archived';

  const paper = (
    <DocumentPaper
      organisationName={organisationName}
      title={document.title}
      sections={DEMO_SECTIONS}
      signature={signed ? DEMO_RECEIPT : undefined}
    />
  );

  const downloadButton = (
    <Button variant="secondary">
      <Download className="size-4" aria-hidden />
      {t('documents.actions.download', { version: document.version })}
    </Button>
  );

  const history = (
    <VersionHistory
      versions={[
        {
          version: document.version,
          detail: signed
            ? `${formatDate(DEMO_RECEIPT.signedAt)} · ${DEMO_RECEIPT.code}`
            : `${t(`documents.templates.${document.type}`)} · ${organisationName}`,
          status: STATUS_OF[state],
          downloadable: signed,
        },
      ]}
    />
  );

  return (
    <div className="space-y-6">
      <DemoStateBar
        value={state}
        onChange={setState}
        options={STATES.map((value) => ({ value, label: t(`demo.state.${value}`) }))}
      />

      <DocumentHeader
        document={document}
        status={STATUS_OF[state]}
        organisationName={organisationName}
      />

      {state === 'questionnaire' && <QuestionnaireStep onSubmit={() => setState('draft')} />}

      {state === 'draft' && <DraftStep onConfirm={() => setState('ready')} />}

      {state === 'ready' && (
        <>
          <div className="space-y-1">
            <h2 className="text-2xl font-semibold">{t('documents.preview.title')}</h2>
            <p className="text-sm text-muted">{t('documents.preview.hint')}</p>
          </div>
          {paper}
          {/* Pas encore signé : on retouche la même version. Seule une modification après
              signature crée une nouvelle version (note « Update pour la maquette » §4). */}
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button variant="secondary" onClick={() => setState('draft')}>
              <PenSquare className="size-4" aria-hidden />
              {t('documents.actions.backToDraft')}
            </Button>
            <Link to={signDocumentPath(document.id)} className={buttonClasses()}>
              <PenLine className="size-4" aria-hidden />
              {t('documents.actions.sign')}
            </Link>
          </div>
          {history}
        </>
      )}

      {signed && (
        <>
          {state === 'toCorrect' && (
            <Alert tone="warning" title={t('documents.correction.title')}>
              {DEMO_CORRECTION_MESSAGE}
            </Alert>
          )}
          {paper}
          <SignatureReceipt />
          {state === 'submitted' && (
            <Alert tone="success" title={t('documents.submitted.title')}>
              {t('documents.submitted.description')}
            </Alert>
          )}
          {state === 'archived' && (
            <Alert tone="success" title={t('documents.archived.title')}>
              {t('documents.archived.description')}
            </Alert>
          )}
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            {downloadButton}
            {state === 'submitted' && (
              <Button variant="secondary" onClick={() => setState('draft')}>
                <FilePlus2 className="size-4" aria-hidden />
                {t('documents.actions.newVersion')}
              </Button>
            )}
            {state === 'toCorrect' && (
              <Button onClick={() => setState('draft')}>
                <FilePlus2 className="size-4" aria-hidden />
                {t('documents.actions.startCorrection')}
              </Button>
            )}
          </div>
          {history}
        </>
      )}
    </div>
  );
}
