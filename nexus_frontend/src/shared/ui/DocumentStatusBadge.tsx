import { t } from '@/locales';
import type { DocumentStatus } from '@/shared/domain';
import { Badge, type BadgeTone } from './Badge';

const TONES: Record<DocumentStatus, BadgeTone> = {
  draft: 'warning',
  ready: 'neutral',
  submitted: 'primary',
  toCorrect: 'danger',
  archived: 'success',
};

/** Statut d'un document : Brouillon, Prêt à signer, Signé et soumis, À corriger, Archivé. */
export function DocumentStatusBadge({ status }: { status: DocumentStatus }) {
  return (
    <Badge tone={TONES[status]} dot>
      {t(`documents.status.${status}`)}
    </Badge>
  );
}
