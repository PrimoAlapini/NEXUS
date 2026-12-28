import { ArrowUpRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import { t } from '@/locales';
import { documentPath } from '@/shared/config/routes';
import { formatDate } from '@/shared/lib/format';
import { DocumentStatusBadge } from '@/shared/ui/DocumentStatusBadge';
import { DOCUMENT_TYPE_ICONS } from '@/shared/ui/documentTypes';
import type { DocumentSummary } from '../types';

const COLUMNS = 'md:grid-cols-[minmax(0,1fr)_12rem_9rem_1.5rem]';

interface DocumentTableProps<T extends DocumentSummary> {
  documents: T[];
  /** Adresse ouverte par une ligne. Par défaut : la page du document côté auteur. */
  linkTo?: (document: T) => string;
  /** Précision ajoutée sous le titre (ex. l'auteur, dans la file du SG). */
  detail?: (document: T) => string;
}

/**
 * Liste de documents (maquettes 03, 17, 18, 23) : tableau sur ordinateur, lignes empilées
 * sur mobile.
 */
export function DocumentTable<T extends DocumentSummary>({
  documents,
  linkTo = (document) => documentPath(document.id),
  detail,
}: DocumentTableProps<T>) {
  return (
    <div className="overflow-hidden rounded-2xl border border-border bg-surface">
      {/* En-têtes de colonnes (ordinateur) */}
      <div
        className={`hidden gap-4 border-b border-border px-5 py-3 text-xs text-muted md:grid ${COLUMNS}`}
      >
        <span>{t('home.columnDocument')}</span>
        <span>{t('home.columnUpdated')}</span>
        <span>{t('home.columnStatus')}</span>
      </div>
      <ul className="divide-y divide-border">
        {documents.map((document) => {
          const Icon = DOCUMENT_TYPE_ICONS[document.type];
          return (
            // Les archives listent chaque version : la clé tient compte de la version.
            <li key={`${document.id}-${document.version}`}>
              <Link
                to={linkTo(document)}
                className={`grid grid-cols-[minmax(0,1fr)_auto] items-center gap-4 px-5 py-4 transition hover:bg-surface-raised ${COLUMNS}`}
              >
                <span className="flex min-w-0 items-center gap-3">
                  <span className="grid size-9 shrink-0 place-items-center rounded-lg border border-primary/30 bg-primary-soft text-primary-text">
                    <Icon className="size-4" aria-hidden />
                  </span>
                  <span className="min-w-0">
                    <span className="block truncate font-semibold">{document.title}</span>
                    <span className="block text-xs text-muted">
                      {t(`documents.types.${document.type}.name`)} ·{' '}
                      {t('documents.version', { version: document.version })}
                      {detail && ` · ${detail(document)}`}
                    </span>
                  </span>
                </span>
                <span className="hidden text-sm text-muted md:block">
                  {formatDate(document.updatedAt)}
                </span>
                <span>
                  <DocumentStatusBadge status={document.status} />
                </span>
                <ArrowUpRight className="hidden size-4 text-muted md:block" aria-hidden />
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
