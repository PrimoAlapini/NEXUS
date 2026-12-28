import { ArrowLeft, FileSearch, PenLine } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom';
import { toast } from 'sonner';
import {
  DocumentPaper,
  toPaper,
  useDocument,
  useSignDocument,
  type DocumentDetail,
} from '@/features/documents';
import { t } from '@/locales';
import { errorMessage, toApiError } from '@/shared/api';
import { documentPath, ROUTES } from '@/shared/config/routes';
import { fullName } from '@/shared/lib/fullName';
import { useCurrentOrganisation, useCurrentUser } from '@/shared/session';
import { Alert } from '@/shared/ui/Alert';
import { Avatar } from '@/shared/ui/Avatar';
import { Button } from '@/shared/ui/Button';
import { Card } from '@/shared/ui/Card';
import { EmptyState } from '@/shared/ui/EmptyState';
import { Eyebrow } from '@/shared/ui/Eyebrow';
import { Field } from '@/shared/ui/Field';
import { LoadError } from '@/shared/ui/LoadError';
import { PageHeader } from '@/shared/ui/PageHeader';
import { Spinner } from '@/shared/ui/Spinner';
import { buttonClasses } from '@/shared/ui/styles';
import { Textarea } from '@/shared/ui/Textarea';
import { SignaturePad } from '../components/SignaturePad';

/** Signature d'une version figée, puis transmission au secrétariat (maquette 15). */
export function SignDocumentPage() {
  const id = Number(useParams().id);
  const valid = Number.isInteger(id) && id > 0;
  const query = useDocument(valid ? id : 0);

  if (!valid || (query.error && toApiError(query.error).kind === 'notFound')) {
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
  if (query.error) {
    return (
      <LoadError
        error={query.error}
        onRetry={() => void query.refetch()}
        loading={query.isFetching}
      />
    );
  }
  if (!query.data) {
    return (
      <div className="grid place-items-center py-16">
        <Spinner />
      </div>
    );
  }
  // Seul un texte validé se signe : sinon, retour à la page du document.
  if (query.data.status !== 'ready') return <Navigate to={documentPath(id)} replace />;
  return <SignForm document={query.data} />;
}

function SignForm({ document }: { document: DocumentDetail }) {
  const user = useCurrentUser();
  const organisationName = useCurrentOrganisation().name;
  const navigate = useNavigate();
  const sign = useSignDocument(document.id);
  const [image, setImage] = useState<string | null>(null);
  const [message, setMessage] = useState('');
  // L'auteur coche lui-même : rien n'est pré-coché.
  const [consent, setConsent] = useState(false);

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (!image || !consent) return;
    sign.mutate(
      { image, consent, message: message.trim() || null },
      {
        onSuccess: () => {
          toast.success(t('signature.done'));
          void navigate(documentPath(document.id), { replace: true });
        },
      },
    );
  }

  const error = sign.error && toApiError(sign.error);
  const problem = error && (Object.values(error.fieldErrors)[0]?.[0] ?? errorMessage(sign.error));

  return (
    <div className="space-y-6">
      <div>
        <Link
          to={documentPath(document.id)}
          className={buttonClasses({ variant: 'secondary', size: 'sm' })}
        >
          <ArrowLeft className="size-4" aria-hidden />
          {t('signature.back')}
        </Link>
      </div>
      <PageHeader
        eyebrow={<Eyebrow>{t('signature.eyebrow')}</Eyebrow>}
        title={t('signature.title')}
        description={t('signature.description')}
      />

      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <Card>
          <form onSubmit={handleSubmit} className="space-y-5" noValidate>
            <div className="flex items-center gap-3">
              <span className="grid size-10 shrink-0 place-items-center rounded-lg border border-primary/30 bg-primary-soft text-primary-text">
                <PenLine className="size-5" aria-hidden />
              </span>
              <div>
                <h2 className="text-2xl font-semibold">{t('signature.padTitle')}</h2>
                <p className="text-sm text-muted">
                  {t('documents.history.version', { version: document.version })}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-3 rounded-xl border border-border bg-surface-raised p-3">
              <Avatar name={fullName(user)} />
              <div className="min-w-0 flex-1">
                <p className="text-xs text-muted">{t('signature.signingAs')}</p>
                <p className="truncate font-semibold">{fullName(user)}</p>
              </div>
            </div>

            <SignaturePad onChange={setImage} disabled={sign.isPending} />

            <Field label={t('signature.message')} optional>
              {(control) => (
                <Textarea
                  rows={3}
                  maxLength={1000}
                  value={message}
                  onChange={(event) => setMessage(event.target.value)}
                  placeholder={t('signature.messagePlaceholder')}
                  {...control}
                />
              )}
            </Field>

            <label className="flex items-start gap-3 text-sm">
              <input
                type="checkbox"
                checked={consent}
                onChange={(event) => setConsent(event.target.checked)}
                className="mt-0.5 size-4 shrink-0 accent-[var(--nx-primary)]"
              />
              {t('signature.consent')}
            </label>

            {problem && <Alert tone="danger">{problem}</Alert>}

            <Button
              type="submit"
              size="lg"
              fullWidth
              loading={sign.isPending}
              disabled={!consent || !image}
              title={!image ? t('signature.drawFirst') : undefined}
            >
              <PenLine className="size-4" aria-hidden />
              {t('signature.submit')}
            </Button>
          </form>
        </Card>

        <DocumentPaper
          organisationName={organisationName}
          title={document.title}
          sections={toPaper(document.sections)}
          className="lg:sticky lg:top-20"
        />
      </div>
    </div>
  );
}
