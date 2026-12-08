import { ArrowLeft, Building2, Mail, Power, PowerOff } from 'lucide-react';
import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { t } from '@/locales';
import { ROUTES } from '@/shared/config/routes';
import { useDemoState } from '@/shared/hooks/useDemoState';
import { formatDate } from '@/shared/lib/format';
import { Alert } from '@/shared/ui/Alert';
import { Avatar } from '@/shared/ui/Avatar';
import { Badge } from '@/shared/ui/Badge';
import { Button } from '@/shared/ui/Button';
import { Card } from '@/shared/ui/Card';
import { DemoStateBar } from '@/shared/ui/DemoStateBar';
import { EmptyState } from '@/shared/ui/EmptyState';
import { PageHeader } from '@/shared/ui/PageHeader';
import { buttonClasses } from '@/shared/ui/styles';
import { OrganisationStatusBadge } from '../components/OrganisationStatusBadge';
import { findDemoOrganisation, PLATFORM_STATUSES, type PlatformOrganisation } from '../demo';

/** Fiche d'une organisation (Super Admin) : infos, SG, activation, désactivation. */
export function OrganisationDetailPage() {
  const organisation = findDemoOrganisation(useParams().id);

  if (!organisation) {
    return (
      <EmptyState
        icon={Building2}
        title={t('platform.detail.notFoundTitle')}
        description={t('platform.detail.notFoundDescription')}
        action={
          <Link to={ROUTES.adminOrganisations} className={buttonClasses({ variant: 'secondary' })}>
            <ArrowLeft className="size-4" aria-hidden />
            {t('platform.detail.back')}
          </Link>
        }
      />
    );
  }

  // `key` : repart d'un état propre quand on passe d'une organisation à une autre.
  return <OrganisationDetail key={organisation.id} organisation={organisation} />;
}

function OrganisationDetail({ organisation }: { organisation: PlatformOrganisation }) {
  // Démo : l'aperçu permet de voir la fiche dans chacun des 3 statuts.
  const [status, setStatus] = useDemoState(PLATFORM_STATUSES, organisation.status);
  const [resent, setResent] = useState(false);
  const sgActivated = status !== 'pending';
  const sgName = organisation.sg.name ?? organisation.sg.email;

  const infos = [
    { label: t('platform.detail.code'), value: organisation.code },
    { label: t('platform.detail.created'), value: formatDate(organisation.createdAt) },
    { label: t('platform.detail.members'), value: String(organisation.members) },
    { label: t('platform.detail.signed'), value: String(organisation.signedDocuments) },
  ];

  return (
    <div className="space-y-6">
      <DemoStateBar
        value={status}
        onChange={setStatus}
        options={[
          { value: 'active', label: t('demo.state.active') },
          { value: 'pending', label: t('demo.state.pending') },
          { value: 'disabled', label: t('demo.state.orgDisabled') },
        ]}
      />

      <PageHeader
        eyebrow={
          <Link
            to={ROUTES.adminOrganisations}
            className="inline-flex items-center gap-1.5 hover:text-foreground"
          >
            <ArrowLeft className="size-4" aria-hidden />
            {t('platform.detail.back')}
          </Link>
        }
        title={
          <span className="flex flex-wrap items-center gap-3">
            {organisation.name}
            <OrganisationStatusBadge status={status} />
          </span>
        }
        description={t('platform.detail.createdAt', { date: formatDate(organisation.createdAt) })}
      />

      <div className="grid items-start gap-4 lg:grid-cols-2">
        {/* Informations */}
        <Card className="space-y-4">
          <h2 className="text-xl font-semibold">{t('platform.detail.info')}</h2>
          <dl className="grid grid-cols-2 gap-4">
            {infos.map((info) => (
              <div
                key={info.label}
                className="rounded-xl border border-border bg-surface-raised p-3"
              >
                <dt className="text-xs text-muted">{info.label}</dt>
                <dd className="mt-1 font-display text-xl font-semibold">{info.value}</dd>
              </div>
            ))}
          </dl>
        </Card>

        {/* Secrétaire Général */}
        <Card className="space-y-4">
          <h2 className="text-xl font-semibold">{t('platform.detail.sg')}</h2>
          <div className="flex items-center gap-3">
            {sgActivated ? (
              <Avatar name={sgName} />
            ) : (
              <span className="grid size-10 place-items-center rounded-full border border-dashed border-border text-muted">
                <Mail className="size-4" aria-hidden />
              </span>
            )}
            <div className="min-w-0 flex-1">
              <p className="truncate font-semibold">
                {sgActivated ? sgName : t('platform.detail.sgPendingName')}
              </p>
              <p className="truncate text-sm text-muted">{organisation.sg.email}</p>
            </div>
            <Badge tone={sgActivated ? 'success' : 'warning'} dot>
              {sgActivated ? t('platform.detail.sgActive') : t('platform.status.pending')}
            </Badge>
          </div>
          {!sgActivated && (
            <>
              <Alert tone="warning">
                {t('platform.detail.sgPendingNotice', { date: formatDate(organisation.invitedAt) })}
              </Alert>
              {resent && <Alert tone="success">{t('platform.detail.resent')}</Alert>}
              <Button variant="secondary" onClick={() => setResent(true)}>
                <Mail className="size-4" aria-hidden />
                {t('platform.detail.resend')}
              </Button>
            </>
          )}
        </Card>
      </div>

      {/* Accès à l'espace */}
      <Card className="space-y-4">
        <h2 className="text-xl font-semibold">{t('platform.detail.dangerZone')}</h2>
        {status === 'disabled' ? (
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <Alert tone="warning" title={t('platform.detail.disabledTitle')} className="flex-1">
              {t('platform.detail.disabledDescription')}
            </Alert>
            <Button onClick={() => setStatus('active')}>
              <Power className="size-4" aria-hidden />
              {t('platform.detail.enable')}
            </Button>
          </div>
        ) : (
          <div className="flex flex-col gap-4 rounded-xl border border-danger/30 p-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-1">
              <p className="font-semibold">{t('platform.detail.disableTitle')}</p>
              <p className="text-sm text-muted">{t('platform.detail.disableDescription')}</p>
            </div>
            <Button variant="danger" onClick={() => setStatus('disabled')}>
              <PowerOff className="size-4" aria-hidden />
              {t('platform.detail.disable')}
            </Button>
          </div>
        )}
      </Card>
    </div>
  );
}
