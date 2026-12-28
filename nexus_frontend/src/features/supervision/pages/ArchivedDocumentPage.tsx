import { ArrowLeft, Download, FileSearch } from 'lucide-react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import {
  DocumentHeader,
  DocumentPaper,
  SignatureReceipt,
  signatureImageUrl,
  VersionHistory,
  versionFileUrl,
} from '@/features/documents';
import { t } from '@/locales';
import { toApiError } from '@/shared/api';
import { ROUTES } from '@/shared/config/routes';
import { formatDate } from '@/shared/lib/format';
import { useCurrentOrganisation } from '@/shared/session';
import { EmptyState } from '@/shared/ui/EmptyState';
import { LoadError } from '@/shared/ui/LoadError';
import { Spinner } from '@/shared/ui/Spinner';
import { buttonClasses } from '@/shared/ui/styles';
import { useArchive } from '../api';
import type { SignedDocument } from '../types';

/** Version archivée, en lecture seule (maquette 24). `?version=` : sinon la dernière archivée. */
export function ArchivedDocumentPage() {
  const id = Number(useParams().id);
  const requested = Number(useSearchParams()[0].get('version'));
  const version = Number.isInteger(requested) && requested > 0 ? requested : null;
  const valid = Number.isInteger(id) && id > 0;
  const query = useArchive(valid ? id : 0, version);

  if (!valid || (query.error && toApiError(query.error).kind === 'notFound')) {
    return (
      <EmptyState
        icon={FileSearch}
        title={t('supervision.archives.notFoundTitle')}
        description={t('supervision.archives.notFoundDescription')}
        action={
          <Link to={ROUTES.archives} className={buttonClasses({ variant: 'secondary' })}>
            <ArrowLeft className="size-4" aria-hidden />
            {t('pages.archives')}
          </Link>
        }
      />
    );
  }
  if (query.data) return <ArchivedDocument document={query.data} />;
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

function ArchivedDocument({ document }: { document: SignedDocument }) {
  const organisationName = useCurrentOrganisation().name;

  return (
    <div className="space-y-6">
      <DocumentHeader
        document={document}
        status={document.status}
        organisationName={organisationName}
        back={{ to: ROUTES.archives, label: t('pages.archives') }}
      />
      <p className="-mt-3 text-sm text-muted">
        {t('supervision.archives.byline', {
          name: document.author.name,
          mandate: document.mandate.name,
          reference: document.reference,
        })}
      </p>

      <div className="flex justify-end">
        <a
          href={versionFileUrl(document.id, document.version)}
          download
          className={buttonClasses({ variant: 'secondary' })}
        >
          <Download className="size-4" aria-hidden />
          {t('documents.actions.download', { version: document.version })}
        </a>
      </div>

      <SignatureReceipt signature={document.signature} />

      <DocumentPaper
        organisationName={organisationName}
        title={document.title}
        sections={document.sections.map((section) => ({
          title: section.title,
          text: section.body,
        }))}
        signature={{
          info: document.signature,
          imageUrl: signatureImageUrl(document.id, document.version),
        }}
      />

      <VersionHistory
        versions={[...document.versions].reverse().map((entry) => ({
          version: entry.version,
          detail: t('documents.history.signed', {
            date: formatDate(entry.signedAt),
            code: entry.verificationCode,
          }),
          status: entry.status,
          downloadUrl: versionFileUrl(document.id, entry.version),
        }))}
      />
    </div>
  );
}
