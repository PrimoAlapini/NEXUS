import { FileBox } from 'lucide-react';
import { t } from '@/locales';
import { useCurrentOrganisation, useCurrentUser } from '@/shared/session';
import { Badge } from '@/shared/ui/Badge';
import { Eyebrow } from '@/shared/ui/Eyebrow';
import { PageHeader } from '@/shared/ui/PageHeader';
import { DocumentTypeGrid } from '../components/DocumentTypeGrid';
import { OnboardingGate } from '../components/OnboardingGate';

/** Choix du type de document (maquette 06). */
export function NewDocumentPage() {
  const user = useCurrentUser();
  const organisation = useCurrentOrganisation();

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
      <OnboardingGate>
        <DocumentTypeGrid roles={user.roles} />
      </OnboardingGate>
    </div>
  );
}
