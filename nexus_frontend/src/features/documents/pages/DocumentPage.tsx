import { ArrowLeft, FileSearch, PenLine, PenSquare, Trash2 } from 'lucide-react';
import { useCallback, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';
import { t } from '@/locales';
import { errorMessage, toApiError } from '@/shared/api';
import { ROUTES } from '@/shared/config/routes';
import { formatDate } from '@/shared/lib/format';
import { useCurrentOrganisation } from '@/shared/session';
import { Alert } from '@/shared/ui/Alert';
import { Button } from '@/shared/ui/Button';
import { Dialog } from '@/shared/ui/Dialog';
import { EmptyState } from '@/shared/ui/EmptyState';
import { LoadError } from '@/shared/ui/LoadError';
import { Spinner } from '@/shared/ui/Spinner';
import { buttonClasses } from '@/shared/ui/styles';
import { useDeleteDocument, useDocument, useReopenDraft } from '../api';
import { DocumentHeader } from '../components/DocumentHeader';
import { DocumentPaper } from '../components/DocumentPaper';
import { DraftStep } from '../components/DraftStep';
import { QuestionnaireStep } from '../components/QuestionnaireStep';
import { VersionHistory } from '../components/VersionHistory';
import { toPaper, type DocumentDetail } from '../types';

/** Page d'un document (maquettes 11 à 14). Son contenu suit l'étape en cours. */
export function DocumentPage() {
  const id = Number(useParams().id);
  const valid = Number.isInteger(id) && id > 0;
  const query = useDocument(valid ? id : 0);

  if (!valid || (query.error && toApiError(query.error).kind === 'notFound')) {
    return <NotFound />;
  }
  if (query.data) return <DocumentView key={query.data.id} document={query.data} />;
  if (query.error) {
    return (
      <LoadError
        error={query.error}
        onRetry={() => void query.refetch()}
        loading={query.isFetching}
      />
    );
  }
  return (
    <div className="grid place-items-center py-16">
      <Spinner />
    </div>
  );
}

function NotFound() {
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

/** Contexte rappelé sous le titre : commission, mois, projet, date prévue. */
function contextLine(document: DocumentDetail): string {
  const parts = [
    document.commission?.name,
    document.project && t('documents.page.project', { title: document.project.title }),
    document.plannedDate &&
      t('documents.page.plannedDate', { date: formatDate(document.plannedDate) }),
    document.periodLabel,
    t('documents.page.mandate', { name: document.mandate.name }),
  ];
  return parts.filter(Boolean).join(' · ');
}

function DocumentView({ document }: { document: DocumentDetail }) {
  const organisationName = useCurrentOrganisation().name;
  const [params, setParams] = useSearchParams();
  const [deleting, setDeleting] = useState(false);
  const reopen = useReopenDraft(document.id);
  const closeDeleting = useCallback(() => setDeleting(false), []);

  // Brouillon : questionnaire tant que le texte n'est pas rédigé, ou sur demande (?etape=questionnaire).
  const step =
    document.status !== 'draft'
      ? 'text'
      : document.sections.length === 0 || params.get('etape') === 'questionnaire'
        ? 'questionnaire'
        : 'draft';
  const goTo = (next: 'questionnaire' | 'draft') =>
    setParams(next === 'questionnaire' ? { etape: 'questionnaire' } : {}, { replace: true });

  return (
    <div className="space-y-6">
      <DocumentHeader
        document={document}
        status={document.status}
        organisationName={organisationName}
      />
      <p className="-mt-3 text-sm text-muted">{contextLine(document)}</p>

      {step === 'questionnaire' && (
        <QuestionnaireStep document={document} onDrafted={() => goTo('draft')} />
      )}

      {step === 'draft' && (
        <DraftStep document={document} onEditAnswers={() => goTo('questionnaire')} />
      )}

      {step === 'text' && (
        <>
          <div className="space-y-1">
            <h2 className="text-2xl font-semibold">{t('documents.preview.title')}</h2>
            <p className="text-sm text-muted">{t('documents.preview.hint')}</p>
          </div>
          <DocumentPaper
            organisationName={organisationName}
            title={document.title}
            sections={toPaper(document.sections)}
          />
          {document.status === 'ready' && (
            <>
              <Alert title={t('documents.ready.title')}>{t('documents.ready.description')}</Alert>
              {reopen.error && <Alert tone="danger">{errorMessage(reopen.error)}</Alert>}
              {/* Pas encore signé : on retouche la même version. */}
              <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                <Button
                  variant="secondary"
                  loading={reopen.isPending}
                  onClick={() => reopen.mutate(undefined, { onSuccess: () => goTo('draft') })}
                >
                  <PenSquare className="size-4" aria-hidden />
                  {t('documents.actions.backToDraft')}
                </Button>
                <Button disabled title={t('documents.ready.signSoon')}>
                  <PenLine className="size-4" aria-hidden />
                  {t('documents.actions.sign')}
                </Button>
              </div>
            </>
          )}
        </>
      )}

      <VersionHistory
        versions={document.versions.map((version) => ({
          version: version.version,
          detail: t('documents.history.detail', {
            date: formatDate(version.createdAt),
            template: document.template.title,
            templateVersion: version.templateVersion,
          }),
          status: version.status,
          downloadable: false,
        }))}
      />

      {document.canDelete && (
        <div className="flex justify-end">
          <Button variant="ghost" size="sm" onClick={() => setDeleting(true)}>
            <Trash2 className="size-4" aria-hidden />
            {t('documents.delete.action')}
          </Button>
        </div>
      )}
      {deleting && <DeleteDialog document={document} onClose={closeDeleting} />}
    </div>
  );
}

function DeleteDialog({ document, onClose }: { document: DocumentDetail; onClose: () => void }) {
  const navigate = useNavigate();
  const remove = useDeleteDocument(document.id);

  function confirm() {
    remove.mutate(undefined, {
      onSuccess: () => {
        toast.success(t('documents.delete.done', { title: document.title }));
        void navigate(ROUTES.documents, { replace: true });
      },
    });
  }

  return (
    <Dialog
      open
      onClose={onClose}
      title={t('documents.delete.title')}
      description={t('documents.delete.description', { title: document.title })}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            {t('common.cancel')}
          </Button>
          <Button variant="danger" loading={remove.isPending} onClick={confirm}>
            <Trash2 className="size-4" aria-hidden />
            {t('documents.delete.confirm')}
          </Button>
        </>
      }
    >
      {remove.error && <Alert tone="danger">{errorMessage(remove.error)}</Alert>}
    </Dialog>
  );
}
