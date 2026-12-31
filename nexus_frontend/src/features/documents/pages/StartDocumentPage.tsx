import { ArrowLeft, FileQuestion, Lock } from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { t } from '@/locales';
import { ROUTES } from '@/shared/config/routes';
import { useCurrentOrganisation, useCurrentUser } from '@/shared/session';
import {
  canCreateDocument,
  DOCUMENT_TYPE_CODES,
  DOCUMENT_TYPES,
  type DocumentType,
} from '@/shared/domain';
import { EmptyState } from '@/shared/ui/EmptyState';
import { Eyebrow } from '@/shared/ui/Eyebrow';
import { PageHeader } from '@/shared/ui/PageHeader';
import { buttonClasses } from '@/shared/ui/styles';
import { useActiveTemplates } from '../api';
import { ContextForm } from '../components/ContextForm';
import { OnboardingGate } from '../components/OnboardingGate';
import { ProxyForm } from '../components/ProxyForm';
import { TemplateCard } from '../components/TemplateCard';

function parseType(value: string | undefined): DocumentType | undefined {
  const code = value?.toUpperCase();
  return DOCUMENT_TYPE_CODES.find((type) => type === code);
}

/** Démarrer un document d'un type donné (maquettes 07 à 10). */
export function StartDocumentPage() {
  return (
    <OnboardingGate>
      <StartDocument />
    </OnboardingGate>
  );
}

function StartDocument() {
  const user = useCurrentUser();
  const type = parseType(useParams().type);
  const organisationName = useCurrentOrganisation().name;
  const templates = useActiveTemplates();
  // undefined : chargement ; null : pas de gabarit actif pour ce type.
  const template = templates.data
    ? (templates.data.find((item) => item.documentType === type) ?? null)
    : undefined;

  const backLink = (
    <Link to={ROUTES.newDocument} className={buttonClasses({ variant: 'secondary', size: 'sm' })}>
      <ArrowLeft className="size-4" aria-hidden />
      {t('documents.start.back')}
    </Link>
  );

  if (!type) {
    return (
      <EmptyState
        icon={FileQuestion}
        title={t('documents.start.notFoundTitle')}
        description={t('documents.start.notFoundDescription')}
        action={backLink}
      />
    );
  }

  if (!canCreateDocument(user.roles, type)) {
    return (
      <EmptyState
        icon={Lock}
        title={t('documents.start.lockedTitle')}
        description={t(`documents.locked.${DOCUMENT_TYPES[type].requiredRole}`)}
        action={backLink}
      />
    );
  }

  return (
    <div className="space-y-6">
      <div>{backLink}</div>
      <PageHeader
        eyebrow={<Eyebrow>{type}</Eyebrow>}
        title={type === 'PRO' ? t('documents.proxy.title') : t(`documents.types.${type}.name`)}
        description={t(`documents.types.${type}.description`)}
      />

      {type === 'PRO' ? (
        <ProxyForm user={user} />
      ) : (
        <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
          <ContextForm
            type={type}
            organisationName={organisationName}
            mandateId={user.mandate?.id}
            officerCommissions={user.commissions}
            disabled={template === null || template?.modelVersion === null}
          />
          <TemplateCard template={template} />
        </div>
      )}
    </div>
  );
}
