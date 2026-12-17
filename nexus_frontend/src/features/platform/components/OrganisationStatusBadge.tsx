import { t } from '@/locales';
import { Badge, type BadgeTone } from '@/shared/ui/Badge';
import type { PlatformOrganisationStatus } from '../types';

const TONES: Record<PlatformOrganisationStatus, BadgeTone> = {
  active: 'success',
  pending: 'warning',
  disabled: 'neutral',
};

/** Statut d'une organisation : Active, En attente (SG pas encore activé), Désactivée. */
export function OrganisationStatusBadge({ status }: { status: PlatformOrganisationStatus }) {
  return (
    <Badge tone={TONES[status]} dot>
      {t(`platform.status.${status}`)}
    </Badge>
  );
}
