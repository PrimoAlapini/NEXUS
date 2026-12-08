import { Archive, SearchX } from 'lucide-react';
import { useState } from 'react';
import { DocumentFilters, DocumentTable, filterDocuments } from '@/features/documents';
import { t } from '@/locales';
import { archivePath } from '@/shared/config/routes';
import { DOCUMENT_TYPE_CODES, type DocumentType } from '@/shared/domain';
import { useDemoState } from '@/shared/hooks/useDemoState';
import { DemoStateBar } from '@/shared/ui/DemoStateBar';
import { EmptyState } from '@/shared/ui/EmptyState';
import { Eyebrow } from '@/shared/ui/Eyebrow';
import { PageHeader } from '@/shared/ui/PageHeader';
import { DEMO_ARCHIVES } from '../demo';

const STATES = ['withData', 'empty'] as const;

/** Archives de l'organisation (maquettes 23 et 25), en lecture pour chaque membre. */
export function ArchivesPage() {
  const [state, setState] = useDemoState(STATES, 'withData');
  const [search, setSearch] = useState('');
  const [type, setType] = useState<DocumentType | ''>('');

  const archives = state === 'empty' ? [] : DEMO_ARCHIVES;
  const documents = filterDocuments(archives, search, type);

  return (
    <div className="space-y-6">
      <DemoStateBar
        value={state}
        onChange={setState}
        options={[
          { value: 'withData', label: t('supervision.archives.withData') },
          { value: 'empty', label: t('supervision.archives.empty') },
        ]}
      />

      <PageHeader
        eyebrow={<Eyebrow>{t('documents.eyebrow')}</Eyebrow>}
        title={t('pages.archives')}
        description={t('supervision.archives.description')}
      />

      {archives.length === 0 ? (
        <EmptyState
          icon={Archive}
          title={t('supervision.archives.emptyTitle')}
          description={t('supervision.archives.emptyDescription')}
        />
      ) : (
        <>
          <DocumentFilters
            search={search}
            onSearchChange={setSearch}
            type={type}
            onTypeChange={setType}
            types={DOCUMENT_TYPE_CODES.filter((code) => code !== 'PRO')}
          />
          {documents.length === 0 ? (
            <EmptyState
              icon={SearchX}
              title={t('documents.list.noResultTitle')}
              description={t('documents.list.noResultDescription')}
            />
          ) : (
            <DocumentTable documents={documents} linkTo={(document) => archivePath(document.id)} />
          )}
        </>
      )}
    </div>
  );
}
