import { Archive, SearchX } from 'lucide-react';
import { useDeferredValue, useState } from 'react';
import { DocumentFilters, DocumentTable } from '@/features/documents';
import { t } from '@/locales';
import { archivePath } from '@/shared/config/routes';
import { DOCUMENT_TYPE_CODES, type DocumentType } from '@/shared/domain';
import { EmptyState } from '@/shared/ui/EmptyState';
import { Eyebrow } from '@/shared/ui/Eyebrow';
import { PageHeader } from '@/shared/ui/PageHeader';
import { QueryState } from '@/shared/ui/QueryState';
import { useArchives } from '../api';

/** Archives de l'organisation (maquettes 23 et 25), en lecture pour chaque membre. */
export function ArchivesPage() {
  const [search, setSearch] = useState('');
  const [type, setType] = useState<DocumentType | ''>('');
  const query = useDeferredValue(search.trim());
  const archives = useArchives(type, query);
  const filtered = Boolean(type || query);

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={<Eyebrow>{t('documents.eyebrow')}</Eyebrow>}
        title={t('pages.archives')}
        description={t('supervision.archives.description')}
      />

      <QueryState query={archives}>
        {(list) =>
          list.length === 0 && !filtered ? (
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
              {list.length === 0 ? (
                <EmptyState
                  icon={SearchX}
                  title={t('documents.list.noResultTitle')}
                  description={t('documents.list.noResultDescription')}
                />
              ) : (
                <DocumentTable
                  documents={list}
                  linkTo={(row) => archivePath(row.id, row.version)}
                  detail={(row) => row.author.name}
                />
              )}
            </>
          )
        }
      </QueryState>
    </div>
  );
}
