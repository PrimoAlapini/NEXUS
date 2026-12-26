import { t } from '@/locales';
import { Alert } from '@/shared/ui/Alert';
import { Badge } from '@/shared/ui/Badge';
import { Card } from '@/shared/ui/Card';
import { Eyebrow } from '@/shared/ui/Eyebrow';
import type { ActiveTemplate } from '../types';

/**
 * Modèle Word utilisé pour ce type de document (maquettes 07 à 09, colonne de droite).
 * `template` : undefined pendant le chargement, null s'il n'y a pas de modèle actif.
 */
export function TemplateCard({ template }: { template: ActiveTemplate | null | undefined }) {
  return (
    <Card className="space-y-4">
      <Eyebrow>{t('documents.start.templateEyebrow')}</Eyebrow>
      {template === null ? (
        <Alert tone="warning" title={t('documents.start.templateMissingTitle')}>
          {t('documents.start.templateMissing')}
        </Alert>
      ) : (
        <>
          <h2 className="text-2xl font-semibold break-words">{template?.title ?? '…'}</h2>
          {template && (
            <Badge>{t('documents.start.templateActive', { version: template.version })}</Badge>
          )}
          <p className="text-sm text-muted">{t('documents.start.templateHint')}</p>
        </>
      )}
    </Card>
  );
}
