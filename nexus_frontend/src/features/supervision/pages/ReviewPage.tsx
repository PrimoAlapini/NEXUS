import { Archive, ArrowLeft, Download, FileSearch, Undo2 } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { toast } from 'sonner';
import {
  DocumentPaper,
  SignatureReceipt,
  signatureImageUrl,
  versionFileUrl,
} from '@/features/documents';
import { t } from '@/locales';
import { errorMessage, toApiError } from '@/shared/api';
import { archivePath, ROUTES } from '@/shared/config/routes';
import { useCurrentOrganisation } from '@/shared/session';
import { Alert } from '@/shared/ui/Alert';
import { Button } from '@/shared/ui/Button';
import { Dialog } from '@/shared/ui/Dialog';
import { DocumentStatusBadge } from '@/shared/ui/DocumentStatusBadge';
import { EmptyState } from '@/shared/ui/EmptyState';
import { Eyebrow } from '@/shared/ui/Eyebrow';
import { Field } from '@/shared/ui/Field';
import { LoadError } from '@/shared/ui/LoadError';
import { SecretariatOnly } from '@/shared/ui/SecretariatOnly';
import { Spinner } from '@/shared/ui/Spinner';
import { buttonClasses } from '@/shared/ui/styles';
import { Textarea } from '@/shared/ui/Textarea';
import { useArchiveSubmission, useRequestCorrection, useSubmission } from '../api';
import type { SignedDocument } from '../types';

/** Examen d'une soumission par le SG (maquette 19), avec ses deux fenêtres (20 et 22). */
export function ReviewPage() {
  return (
    <SecretariatOnly>
      <ReviewLoader />
    </SecretariatOnly>
  );
}

function ReviewLoader() {
  const id = Number(useParams().id);
  const valid = Number.isInteger(id) && id > 0;
  const query = useSubmission(valid ? id : 0);

  if (!valid || (query.error && toApiError(query.error).kind === 'notFound')) {
    return (
      <EmptyState
        icon={FileSearch}
        title={t('supervision.review.notFoundTitle')}
        description={t('supervision.review.notFoundDescription')}
        action={
          <Link to={ROUTES.toValidate} className={buttonClasses({ variant: 'secondary' })}>
            <ArrowLeft className="size-4" aria-hidden />
            {t('pages.toValidate')}
          </Link>
        }
      />
    );
  }
  if (query.data) return <Review key={query.data.id} submission={query.data} />;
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

type OpenDialog = 'correction' | 'archive' | null;

function Review({ submission }: { submission: SignedDocument }) {
  const navigate = useNavigate();
  const organisationName = useCurrentOrganisation().name;
  const [dialog, setDialog] = useState<OpenDialog>(null);
  const [reason, setReason] = useState('');
  const archive = useArchiveSubmission(submission.id);
  const correction = useRequestCorrection(submission.id);
  const pending = submission.status === 'submitted';

  function closeDialog() {
    setDialog(null);
    archive.reset();
    correction.reset();
  }

  function confirmArchive() {
    archive.mutate(undefined, {
      onSuccess: (document) => {
        toast.success(t('supervision.archive.done', { title: document.title }));
        void navigate(archivePath(document.id, document.version), { replace: true });
      },
    });
  }

  function confirmCorrection() {
    correction.mutate(reason.trim(), {
      onSuccess: (document) => {
        toast.success(t('supervision.correction.done', { title: document.title }));
        void navigate(ROUTES.toValidate, { replace: true });
      },
    });
  }

  const correctionError = correction.error && toApiError(correction.error);

  return (
    <div className="space-y-6">
      <div>
        <Link
          to={ROUTES.toValidate}
          className={buttonClasses({ variant: 'secondary', size: 'sm' })}
        >
          <ArrowLeft className="size-4" aria-hidden />
          {t('common.back')}
        </Link>
      </div>

      <header className="flex flex-col-reverse gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0 space-y-2">
          <Eyebrow>{t('supervision.eyebrow')}</Eyebrow>
          <h1 className="text-4xl font-semibold tracking-tight md:text-5xl">{submission.title}</h1>
          <p className="text-muted">
            {submission.author.name} ·{' '}
            {t('documents.page.eyebrow', { type: submission.type, version: submission.version })}
          </p>
        </div>
        <div className="shrink-0">
          <DocumentStatusBadge status={submission.status} />
        </div>
      </header>

      {!pending && <Alert>{t('supervision.review.alreadyDecided')}</Alert>}
      {submission.signature.message && (
        <Alert title={t('supervision.review.message')}>
          <span className="whitespace-pre-line">{submission.signature.message}</span>
        </Alert>
      )}

      <SignatureReceipt signature={submission.signature} />

      <DocumentPaper
        organisationName={organisationName}
        title={submission.title}
        sections={submission.sections.map((section) => ({
          title: section.title,
          text: section.body,
        }))}
        signature={{
          info: submission.signature,
          imageUrl: signatureImageUrl(submission.id, submission.version),
        }}
      />

      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:flex-wrap sm:justify-end">
        <a
          href={versionFileUrl(submission.id, submission.version)}
          download
          className={buttonClasses({ variant: 'secondary' })}
        >
          <Download className="size-4" aria-hidden />
          {t('documents.actions.download', { version: submission.version })}
        </a>
        {pending && (
          <>
            <Button variant="secondary" onClick={() => setDialog('correction')}>
              <Undo2 className="size-4" aria-hidden />
              {t('supervision.actions.requestCorrection')}
            </Button>
            <Button onClick={() => setDialog('archive')}>
              <Archive className="size-4" aria-hidden />
              {t('supervision.actions.archive')}
            </Button>
          </>
        )}
      </div>

      {/* Maquette 20 : le motif est obligatoire, il sera affiché à l'auteur (maquette 21). */}
      <Dialog
        open={dialog === 'correction'}
        onClose={closeDialog}
        title={t('supervision.correction.title')}
        footer={
          <>
            <Button variant="secondary" onClick={closeDialog}>
              {t('common.cancel')}
            </Button>
            <Button
              disabled={!reason.trim()}
              loading={correction.isPending}
              onClick={confirmCorrection}
            >
              {t('supervision.correction.submit')}
            </Button>
          </>
        }
      >
        <Field
          label={t('supervision.correction.reason')}
          hint={t('supervision.correction.hint')}
          error={correctionError?.fieldErrors.reason?.[0]}
        >
          {(control) => (
            <Textarea
              value={reason}
              maxLength={2000}
              onChange={(event) => setReason(event.target.value)}
              placeholder={t('supervision.correction.placeholder')}
              {...control}
            />
          )}
        </Field>
        {correctionError && !correctionError.fieldErrors.reason && (
          <Alert tone="danger" className="mt-3">
            {errorMessage(correction.error)}
          </Alert>
        )}
      </Dialog>

      {/* Maquette 22 */}
      <Dialog
        open={dialog === 'archive'}
        onClose={closeDialog}
        title={t('supervision.archive.title')}
        description={t('supervision.archive.description', {
          title: submission.title,
          version: submission.version,
        })}
        footer={
          <>
            <Button variant="secondary" onClick={closeDialog}>
              {t('common.cancel')}
            </Button>
            <Button loading={archive.isPending} onClick={confirmArchive}>
              {t('supervision.archive.confirm')}
            </Button>
          </>
        }
      >
        {archive.error && <Alert tone="danger">{errorMessage(archive.error)}</Alert>}
      </Dialog>
    </div>
  );
}
