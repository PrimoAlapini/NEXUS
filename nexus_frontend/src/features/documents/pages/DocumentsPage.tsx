import { Plus, SearchX } from 'lucide-react';
import { useDeferredValue, useState } from 'react';
import { Link } from 'react-router-dom';
import { t } from '@/locales';
import { ROUTES } from '@/shared/config/routes';
import { DOCUMENT_TYPE_CODES, type DocumentType } from '@/shared/domain';
import { EmptyState } from '@/shared/ui/EmptyState';
import { Eyebrow } from '@/shared/ui/Eyebrow';
import { PageHeader } from '@/shared/ui/PageHeader';
import { QueryState } from '@/shared/ui/QueryState';
import { buttonClasses } from '@/shared/ui/styles';
import { useDocuments } from '../api';
import { DocumentFilters } from '../components/DocumentFilters';
import { DocumentTable } from '../components/DocumentTable';

/** La procuration n'est jamais enregistrée : elle n'apparaît pas dans la liste. */
const LISTED_TYPES = DOCUMENT_TYPE_CODES.filter((code) => code !== 'PRO');

/** Mes documents (maquette 17) : recherche, filtre par type, liste. */
export function DocumentsPage() {
  const [search, setSearch] = useState('');
  const [type, setType] = useState<DocumentType | ''>('');
  const query = useDeferredValue(search.trim());
  const documents = useDocuments(type, query);
  const filtered = Boolean(type || query);

  const newDocument = (
    <Link to={ROUTES.newDocument} className={buttonClasses()}>
      <Plus className="size-4" aria-hidden />
      {t('nav.newDocument')}
    </Link>
  );

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={<Eyebrow>{t('documents.eyebrow')}</Eyebrow>}
        title={t('pages.documents')}
        description={t('documents.list.description')}
        actions={newDocument}
      />

      <QueryState query={documents}>
        {(list) =>
          list.length === 0 && !filtered ? (
            <EmptyState
              title={t('documents.list.emptyTitle')}
              description={t('documents.list.emptyDescription')}
              action={newDocument}
            />
          ) : (
            <>
              <DocumentFilters
                search={search}
                onSearchChange={setSearch}
                type={type}
                onTypeChange={setType}
                types={LISTED_TYPES}
              />
              {list.length === 0 ? (
                <EmptyState
                  icon={SearchX}
                  title={t('documents.list.noResultTitle')}
                  description={t('documents.list.noResultDescription')}
                />
              ) : (
                <DocumentTable documents={list} />
              )}
            </>
          )
        }
      </QueryState>
    </div>
  );
}
