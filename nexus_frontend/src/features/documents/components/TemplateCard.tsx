import { t } from '@/locales';
import type { DocumentType } from '@/shared/domain';
import { Badge } from '@/shared/ui/Badge';
import { Card } from '@/shared/ui/Card';
import { Eyebrow } from '@/shared/ui/Eyebrow';

/** Modèle Word utilisé pour ce type de document (maquettes 07 à 09, colonne de droite). */
export function TemplateCard({
  type,
  organisationName,
}: {
  type: DocumentType;
  organisationName: string;
}) {
  return (
    <Card className="space-y-4">
      <Eyebrow>{t('documents.start.templateEyebrow')}</Eyebrow>
      <h2 className="text-2xl font-semibold">
        {t('documents.start.templateName', {
          template: t(`documents.templates.${type}`),
          organisation: organisationName,
        })}
      </h2>
      <Badge>{t('documents.start.templateActive', { version: 1 })}</Badge>
      <p className="text-sm text-muted">{t('documents.start.templateHint')}</p>
    </Card>
  );
}
