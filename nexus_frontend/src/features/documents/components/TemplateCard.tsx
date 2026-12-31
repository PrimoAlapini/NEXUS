import { t } from '@/locales';
import { Alert } from '@/shared/ui/Alert';
import { Badge } from '@/shared/ui/Badge';
import { Card } from '@/shared/ui/Card';
import { Eyebrow } from '@/shared/ui/Eyebrow';
import type { ActiveTemplate } from '../types';

/**
 * Gabarit Word de l'organisation et modèle général utilisés pour ce type de document
 * (maquettes 07 à 09, colonne de droite).
 * `template` : undefined pendant le chargement, null s'il n'y a pas de gabarit actif.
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
            <div className="flex flex-wrap gap-2">
              <Badge>{t('documents.start.templateActive', { version: template.version })}</Badge>
              {template.modelVersion !== null && (
                <Badge>
                  {t('documents.start.modelActive', { version: template.modelVersion })}
                </Badge>
              )}
            </div>
          )}
          {template?.modelVersion === null && (
            <Alert tone="warning" title={t('documents.start.modelMissingTitle')}>
              {t('documents.start.modelMissing')}
            </Alert>
          )}
          <p className="text-sm text-muted">{t('documents.start.templateHint')}</p>
        </>
      )}
    </Card>
  );
}
