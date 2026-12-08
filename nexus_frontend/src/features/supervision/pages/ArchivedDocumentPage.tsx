import { ArrowLeft, Download, FileSearch } from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import {
  DEMO_RECEIPT,
  DocumentHeader,
  DocumentPaper,
  SignatureReceipt,
  VersionHistory,
} from '@/features/documents';
import { t } from '@/locales';
import { ROUTES } from '@/shared/config/routes';
import { DEMO_ORGANISATION, useDemoProfile } from '@/shared/demo';
import { formatDate } from '@/shared/lib/format';
import { Button } from '@/shared/ui/Button';
import { EmptyState } from '@/shared/ui/EmptyState';
import { buttonClasses } from '@/shared/ui/styles';
import { DEMO_FINAL_SECTIONS, findDemoArchive } from '../demo';

/** Code de vérification des versions précédentes (démo). */
const PREVIOUS_CODES = ['23LC-TE2T', '7KQP-M4XA', 'B9ZD-31RW'];

/** Version archivée, en lecture seule (maquette 24). */
export function ArchivedDocumentPage() {
  const document = findDemoArchive(useParams().id);
  const { user } = useDemoProfile();
  const organisationName = (user.organisation ?? DEMO_ORGANISATION).name;

  if (!document) {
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

  // Démo : la dernière version est archivée, les précédentes avaient été renvoyées en correction.
  const versions = Array.from({ length: document.version }, (_, index) => {
    const version = document.version - index;
    const latest = index === 0;
    return {
      version,
      detail: `${formatDate(document.updatedAt)} · ${
        latest ? DEMO_RECEIPT.code : PREVIOUS_CODES[(index - 1) % PREVIOUS_CODES.length]
      }`,
      status: latest ? ('archived' as const) : ('toCorrect' as const),
      downloadable: true,
    };
  });

  return (
    <div className="space-y-6">
      <DocumentHeader
        document={document}
        status="archived"
        organisationName={organisationName}
        back={{ to: ROUTES.archives, label: t('pages.archives') }}
      />

      <div className="flex justify-end">
        <Button variant="secondary">
          <Download className="size-4" aria-hidden />
          {t('documents.actions.download', { version: document.version })}
        </Button>
      </div>

      <SignatureReceipt />

      <DocumentPaper
        organisationName={organisationName}
        title={document.title}
        sections={DEMO_FINAL_SECTIONS}
        signature={DEMO_RECEIPT}
      />

      <VersionHistory versions={versions} />
    </div>
  );
}
