import { Plus, SearchX } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { t } from '@/locales';
import { ROUTES } from '@/shared/config/routes';
import { useDemoProfile } from '@/shared/demo';
import { canCreateDocument, DOCUMENT_TYPE_CODES, type DocumentType } from '@/shared/domain';
import { useDemoState } from '@/shared/hooks/useDemoState';
import { DemoStateBar } from '@/shared/ui/DemoStateBar';
import { EmptyState } from '@/shared/ui/EmptyState';
import { Eyebrow } from '@/shared/ui/Eyebrow';
import { PageHeader } from '@/shared/ui/PageHeader';
import { buttonClasses } from '@/shared/ui/styles';
import { DocumentFilters } from '../components/DocumentFilters';
import { DocumentTable } from '../components/DocumentTable';
import { DEMO_DOCUMENTS } from '../demo';
import { filterDocuments } from '../filter';

const STATES = ['withData', 'empty'] as const;

/** Mes documents (maquette 17) : recherche, filtre par type, liste. */
export function DocumentsPage() {
  const { user } = useDemoProfile();
  const [state, setState] = useDemoState(STATES, 'withData');
  const [search, setSearch] = useState('');
  const [type, setType] = useState<DocumentType | ''>('');

  // Démo : seuls les types que le profil peut créer ; filtre d'affichage sur les données en dur.
  const types = DOCUMENT_TYPE_CODES.filter((code) => canCreateDocument(user.roles, code));
  const mine =
    state === 'empty' ? [] : DEMO_DOCUMENTS.filter((document) => types.includes(document.type));
  const documents = filterDocuments(mine, search, type);

  return (
    <div className="space-y-6">
      <DemoStateBar
        value={state}
        onChange={setState}
        options={[
          { value: 'withData', label: t('demo.state.withData') },
          { value: 'empty', label: t('demo.state.empty') },
        ]}
      />

      <PageHeader
        eyebrow={<Eyebrow>{t('documents.eyebrow')}</Eyebrow>}
        title={t('pages.documents')}
        description={t('documents.list.description')}
        actions={
          <Link to={ROUTES.newDocument} className={buttonClasses()}>
            <Plus className="size-4" aria-hidden />
            {t('nav.newDocument')}
          </Link>
        }
      />

      {mine.length === 0 ? (
        <EmptyState
          title={t('documents.list.emptyTitle')}
          description={t('documents.list.emptyDescription')}
          action={
            <Link to={ROUTES.newDocument} className={buttonClasses()}>
              <Plus className="size-4" aria-hidden />
              {t('nav.newDocument')}
            </Link>
          }
        />
      ) : (
        <>
          <DocumentFilters
            search={search}
            onSearchChange={setSearch}
            type={type}
            onTypeChange={setType}
            types={types}
          />

          {documents.length === 0 ? (
            <EmptyState
              icon={SearchX}
              title={t('documents.list.noResultTitle')}
              description={t('documents.list.noResultDescription')}
            />
          ) : (
            <DocumentTable documents={documents} />
          )}
        </>
      )}
    </div>
  );
}
