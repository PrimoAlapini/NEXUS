import { FileBox } from 'lucide-react';
import { t } from '@/locales';
import { DEMO_ORGANISATION, useDemoProfile } from '@/shared/demo';
import { Badge } from '@/shared/ui/Badge';
import { Eyebrow } from '@/shared/ui/Eyebrow';
import { PageHeader } from '@/shared/ui/PageHeader';
import { DocumentTypeGrid } from '../components/DocumentTypeGrid';

/** Choix du type de document (maquette 06). */
export function NewDocumentPage() {
  const { user } = useDemoProfile();
  const organisation = user.organisation ?? DEMO_ORGANISATION;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={<Eyebrow>{t('documents.eyebrow')}</Eyebrow>}
        title={t('documents.new.title')}
        description={t('documents.new.description')}
        actions={
          <Badge className="py-1">
            <FileBox className="size-3.5" aria-hidden />
            {organisation.code}
          </Badge>
        }
      />
      <DocumentTypeGrid roles={user.roles} />
    </div>
  );
}
