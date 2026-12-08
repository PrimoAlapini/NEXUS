import { ArrowUpRight, Lock } from 'lucide-react';
import { Link } from 'react-router-dom';
import { t } from '@/locales';
import { newDocumentPath } from '@/shared/config/routes';
import {
  canCreateDocument,
  DOCUMENT_TYPE_CODES,
  DOCUMENT_TYPES,
  type DocumentType,
  type Role,
} from '@/shared/domain';
import { cn } from '@/shared/lib/cn';
import { DOCUMENT_TYPE_ICONS } from '@/shared/ui/documentTypes';

/**
 * Les 4 types de documents (maquettes 03, 04 et 06).
 * Un type non autorisé reste visible, verrouillé, avec la raison.
 */
export function DocumentTypeGrid({ roles }: { roles: readonly Role[] }) {
  return (
    <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      {DOCUMENT_TYPE_CODES.map((type) => (
        <li key={type}>
          <DocumentTypeCard type={type} allowed={canCreateDocument(roles, type)} />
        </li>
      ))}
    </ul>
  );
}

const cardClasses = 'flex h-full flex-col gap-4 rounded-2xl border border-border bg-surface p-4';

function DocumentTypeCard({ type, allowed }: { type: DocumentType; allowed: boolean }) {
  const Icon = DOCUMENT_TYPE_ICONS[type];

  const body = (
    <>
      <div className="flex items-start justify-between">
        <span
          className={cn(
            'grid size-10 place-items-center rounded-lg border',
            allowed
              ? 'border-primary/30 bg-primary-soft text-primary-text'
              : 'border-border bg-surface-raised text-muted',
          )}
        >
          <Icon className="size-5" aria-hidden />
        </span>
        {allowed ? (
          <ArrowUpRight
            className="size-4 text-muted transition group-hover:text-primary-text"
            aria-hidden
          />
        ) : (
          <Lock className="size-4 text-muted" aria-hidden />
        )}
      </div>
      <div className="space-y-1">
        <p className="text-xs font-bold tracking-[0.2em] text-muted">{type}</p>
        <h3 className="font-sans text-base font-semibold">{t(`documents.types.${type}.name`)}</h3>
        <p className="text-sm text-muted">{t(`documents.types.${type}.description`)}</p>
      </div>
      {!allowed && (
        <p className="mt-auto border-t border-border pt-3 text-xs text-muted">
          {t(`documents.locked.${DOCUMENT_TYPES[type].requiredRole}`)}
        </p>
      )}
    </>
  );

  if (!allowed) {
    return (
      <div className={cn(cardClasses, 'opacity-80')} aria-disabled>
        {body}
      </div>
    );
  }

  return (
    <Link
      to={newDocumentPath(type)}
      className={cn(
        cardClasses,
        'group transition hover:border-primary/50 hover:bg-surface-raised',
        'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring',
      )}
    >
      {body}
    </Link>
  );
}
