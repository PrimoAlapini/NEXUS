import { Archive, ArrowLeft, Download, FileSearch, Undo2 } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { DEMO_RECEIPT, DocumentPaper } from '@/features/documents';
import { t } from '@/locales';
import { archivePath, ROUTES } from '@/shared/config/routes';
import { DEMO_ORGANISATION, useDemoProfile } from '@/shared/demo';
import { Alert } from '@/shared/ui/Alert';
import { Button } from '@/shared/ui/Button';
import { Dialog } from '@/shared/ui/Dialog';
import { DocumentStatusBadge } from '@/shared/ui/DocumentStatusBadge';
import { EmptyState } from '@/shared/ui/EmptyState';
import { Eyebrow } from '@/shared/ui/Eyebrow';
import { Field } from '@/shared/ui/Field';
import { buttonClasses } from '@/shared/ui/styles';
import { Textarea } from '@/shared/ui/Textarea';
import { SecretariatOnly } from '@/shared/ui/SecretariatOnly';
import { DEMO_FINAL_SECTIONS, findDemoSubmission, type Submission } from '../demo';

/** Examen d'une soumission par le SG (maquette 19), avec ses deux fenêtres (20 et 22). */
export function ReviewPage() {
  const submission = findDemoSubmission(useParams().id);

  return (
    <SecretariatOnly>
      {submission ? (
        <Review key={submission.id} submission={submission} />
      ) : (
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
      )}
    </SecretariatOnly>
  );
}

type OpenDialog = 'correction' | 'archive' | null;

function Review({ submission }: { submission: Submission }) {
  const { user } = useDemoProfile();
  const navigate = useNavigate();
  const organisationName = (user.organisation ?? DEMO_ORGANISATION).name;
  const [dialog, setDialog] = useState<OpenDialog>(null);
  const [reason, setReason] = useState('');
  const closeDialog = () => setDialog(null);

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
            {submission.author} ·{' '}
            {t('documents.page.eyebrow', { type: submission.type, version: submission.version })}
          </p>
        </div>
        <div className="shrink-0">
          <DocumentStatusBadge status={submission.status} />
        </div>
      </header>

      {submission.message && (
        <Alert title={t('supervision.review.message')}>{submission.message}</Alert>
      )}

      <DocumentPaper
        organisationName={organisationName}
        title={submission.title}
        sections={DEMO_FINAL_SECTIONS}
        signature={DEMO_RECEIPT}
      />

      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:flex-wrap sm:justify-end">
        <Button variant="secondary">
          <Download className="size-4" aria-hidden />
          {t('documents.actions.download', { version: submission.version })}
        </Button>
        <Button variant="secondary" onClick={() => setDialog('correction')}>
          <Undo2 className="size-4" aria-hidden />
          {t('supervision.actions.requestCorrection')}
        </Button>
        <Button onClick={() => setDialog('archive')}>
          <Archive className="size-4" aria-hidden />
          {t('supervision.actions.archive')}
        </Button>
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
            <Button disabled={!reason.trim()} onClick={() => navigate(ROUTES.toValidate)}>
              {t('supervision.correction.submit')}
            </Button>
          </>
        }
      >
        <Field label={t('supervision.correction.reason')} hint={t('supervision.correction.hint')}>
          {(control) => (
            <Textarea
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              placeholder={t('supervision.correction.placeholder')}
              {...control}
            />
          )}
        </Field>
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
            <Button onClick={() => navigate(archivePath(submission.id))}>
              {t('supervision.archive.confirm')}
            </Button>
          </>
        }
      />
    </div>
  );
}
