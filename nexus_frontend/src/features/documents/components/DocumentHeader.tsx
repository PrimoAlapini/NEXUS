import { ArrowLeft, ChevronRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import { t } from '@/locales';
import { ROUTES } from '@/shared/config/routes';
import type { DocumentStatus } from '@/shared/domain';
import { formatDate } from '@/shared/lib/format';
import { DocumentStatusBadge } from '@/shared/ui/DocumentStatusBadge';
import { Eyebrow } from '@/shared/ui/Eyebrow';
import type { DocumentSummary } from '../types';

interface DocumentHeaderProps {
  document: DocumentSummary;
  status: DocumentStatus;
  organisationName: string;
  /** Lien de retour du fil d'Ariane. Par défaut : « Mes documents ». */
  back?: { to: string; label: string };
}

/** En-tête commun de la page d'un document (maquettes 11 à 16, 21, 24). */
export function DocumentHeader({
  document,
  status,
  organisationName,
  back = { to: ROUTES.documents, label: t('documents.page.backToList') },
}: DocumentHeaderProps) {
  return (
    <header className="space-y-3">
      <nav className="flex items-center gap-2 text-sm">
        <Link
          to={back.to}
          className="inline-flex items-center gap-1.5 font-semibold text-primary-text hover:underline"
        >
          <ArrowLeft className="size-4" aria-hidden />
          {back.label}
        </Link>
        <ChevronRight className="size-4 text-muted" aria-hidden />
        <span className="truncate text-muted">{t(`documents.types.${document.type}.name`)}</span>
      </nav>
      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0 space-y-2">
          <Eyebrow>
            {t('documents.page.eyebrow', { type: document.type, version: document.version })}
          </Eyebrow>
          <h1 className="text-4xl font-semibold tracking-tight md:text-5xl">{document.title}</h1>
          <p className="text-muted">
            {organisationName} · {formatDate(document.updatedAt)}
          </p>
        </div>
        <div className="shrink-0">
          <DocumentStatusBadge status={status} />
        </div>
      </div>
    </header>
  );
}
