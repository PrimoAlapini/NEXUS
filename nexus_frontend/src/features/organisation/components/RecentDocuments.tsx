import { ArrowRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import { DocumentTable, type DocumentSummary } from '@/features/documents';
import { t } from '@/locales';
import { ROUTES } from '@/shared/config/routes';
import { EmptyState } from '@/shared/ui/EmptyState';

/** Derniers documents de l'utilisateur (maquette 03), ou état vide (maquette 04). */
export function RecentDocuments({
  documents,
  loading = false,
}: {
  documents: DocumentSummary[];
  loading?: boolean;
}) {
  return (
    <section className="space-y-4">
      <div className="flex items-end justify-between gap-4">
        <h2 className="text-3xl font-semibold">{t('home.recent')}</h2>
        <Link
          to={ROUTES.documents}
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-primary-text hover:underline"
        >
          {t('common.seeAll')}
          <ArrowRight className="size-4" aria-hidden />
        </Link>
      </div>

      {loading ? null : documents.length === 0 ? (
        <EmptyState title={t('home.emptyTitle')} description={t('home.emptyDescription')} />
      ) : (
        <DocumentTable documents={documents} />
      )}
    </section>
  );
}
