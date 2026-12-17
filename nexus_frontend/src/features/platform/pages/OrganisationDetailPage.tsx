import { ArrowLeft, Building2, Mail, Power, PowerOff, Trash2 } from 'lucide-react';
import { useCallback, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { toast } from 'sonner';
import { t } from '@/locales';
import { errorMessage, toApiError } from '@/shared/api';
import { ROUTES } from '@/shared/config/routes';
import { formatDate } from '@/shared/lib/format';
import { Alert } from '@/shared/ui/Alert';
import { Avatar } from '@/shared/ui/Avatar';
import { Badge } from '@/shared/ui/Badge';
import { Button } from '@/shared/ui/Button';
import { Card } from '@/shared/ui/Card';
import { EmptyState } from '@/shared/ui/EmptyState';
import { LoadError } from '@/shared/ui/LoadError';
import { PageHeader } from '@/shared/ui/PageHeader';
import { Spinner } from '@/shared/ui/Spinner';
import { buttonClasses } from '@/shared/ui/styles';
import {
  isOrganisationId,
  useDeleteOrganisation,
  useOrganisation,
  useOrganisationAction,
} from '../api';
import { DeleteDialog, DisableDialog } from '../components/OrganisationDialogs';
import { OrganisationStatusBadge } from '../components/OrganisationStatusBadge';
import type { PlatformOrganisation } from '../types';

/** Fiche d'une organisation (Super Admin) : infos, SG, désactivation, suppression. */
export function OrganisationDetailPage() {
  const id = useParams().id ?? '';
  const { data: organisation, error, isFetching, refetch } = useOrganisation(id);

  if (!isOrganisationId(id) || (error && toApiError(error).kind === 'notFound')) {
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

  if (!organisation) {
    return error ? (
      <LoadError error={error} onRetry={() => void refetch()} loading={isFetching} />
    ) : (
      <div className="grid place-items-center py-16">
        <Spinner />
      </div>
    );
  }

  // `key` : repart d'un état propre quand on passe d'une organisation à une autre.
  return <OrganisationDetail key={organisation.id} organisation={organisation} />;
}

function OrganisationDetail({ organisation }: { organisation: PlatformOrganisation }) {
  const infos = [
    { label: t('platform.detail.code'), value: organisation.code },
    { label: t('platform.detail.created'), value: formatDate(organisation.createdAt) },
    { label: t('platform.detail.members'), value: String(organisation.members) },
    { label: t('platform.detail.signed'), value: String(organisation.signedDocuments) },
  ];

  return (
    <div className="space-y-6">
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
            <OrganisationStatusBadge status={organisation.status} />
          </span>
        }
        description={t(
          organisation.onboardingCompleted
            ? 'platform.detail.onboardingDone'
            : 'platform.detail.onboardingPending',
        )}
      />

      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2">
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

        <SecretaryCard organisation={organisation} />
      </div>

      <AccessCard organisation={organisation} />
    </div>
  );
}

const SG_BADGES = {
  active: { tone: 'success', label: 'platform.detail.sgActive' },
  invited: { tone: 'warning', label: 'platform.status.pending' },
  disabled: { tone: 'neutral', label: 'platform.detail.sgDisabled' },
} as const;

/** Le Secrétaire Général, et le renvoi de son invitation tant que le compte n'est pas activé. */
function SecretaryCard({ organisation }: { organisation: PlatformOrganisation }) {
  const invitation = useOrganisationAction(organisation.id);
  const { sg } = organisation;

  if (!sg) {
    return (
      <Card className="space-y-4">
        <h2 className="text-xl font-semibold">{t('platform.detail.sg')}</h2>
        <Alert tone="warning">{t('platform.detail.sgMissing')}</Alert>
      </Card>
    );
  }

  const invited = sg.status === 'invited';
  const badge = SG_BADGES[sg.status];

  return (
    <Card className="space-y-4">
      <h2 className="text-xl font-semibold">{t('platform.detail.sg')}</h2>
      <div className="flex items-center gap-3">
        {invited ? (
          <span className="grid size-10 place-items-center rounded-full border border-dashed border-border text-muted">
            <Mail className="size-4" aria-hidden />
          </span>
        ) : (
          <Avatar name={sg.name ?? sg.email} />
        )}
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold">
            {invited ? t('platform.detail.sgPendingName') : (sg.name ?? sg.email)}
          </p>
          <p className="truncate text-sm text-muted">{sg.email}</p>
        </div>
        <Badge tone={badge.tone} dot>
          {t(badge.label)}
        </Badge>
      </div>

      {invited && organisation.status !== 'disabled' && (
        <>
          <Alert tone="warning">
            {sg.invitedAt && sg.invitationExpiresAt
              ? t('platform.detail.sgPendingNotice', {
                  sent: formatDate(sg.invitedAt),
                  expires: formatDate(sg.invitationExpiresAt),
                })
              : t('platform.detail.sgNeverInvited')}
          </Alert>
          {invitation.isSuccess && <Alert tone="success">{t('platform.detail.resent')}</Alert>}
          {invitation.error && <Alert tone="danger">{errorMessage(invitation.error)}</Alert>}
          <Button
            variant="secondary"
            onClick={() => invitation.mutate('invitation')}
            loading={invitation.isPending}
          >
            <Mail className="size-4" aria-hidden />
            {t('platform.detail.resend')}
          </Button>
        </>
      )}
    </Card>
  );
}

/** Désactiver, réactiver ou supprimer l'espace. */
function AccessCard({ organisation }: { organisation: PlatformOrganisation }) {
  const navigate = useNavigate();
  const [dialog, setDialog] = useState<'disable' | 'delete' | null>(null);
  const access = useOrganisationAction(organisation.id);
  const deletion = useDeleteOrganisation(organisation.id);
  const closeDialog = useCallback(() => setDialog(null), []);

  function open(next: 'disable' | 'delete') {
    access.reset();
    deletion.reset();
    setDialog(next);
  }

  return (
    <Card className="space-y-4">
      <h2 className="text-xl font-semibold">{t('platform.detail.dangerZone')}</h2>

      {organisation.status === 'disabled' ? (
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <Alert tone="warning" title={t('platform.detail.disabledTitle')} className="flex-1">
            {t('platform.detail.disabledDescription')}
          </Alert>
          <Button
            loading={access.isPending}
            onClick={() =>
              access.mutate('enable', {
                onSuccess: () => toast.success(t('platform.detail.enabledToast')),
                onError: (error) => toast.error(errorMessage(error)),
              })
            }
          >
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
          <Button variant="danger" onClick={() => open('disable')}>
            <PowerOff className="size-4" aria-hidden />
            {t('platform.detail.disable')}
          </Button>
        </div>
      )}

      <div className="flex flex-col gap-4 rounded-xl border border-danger/30 p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <p className="font-semibold">{t('platform.detail.deleteTitle')}</p>
          <p className="text-sm text-muted">{t('platform.detail.deleteDescription')}</p>
        </div>
        <Button variant="danger" onClick={() => open('delete')}>
          <Trash2 className="size-4" aria-hidden />
          {t('platform.detail.delete')}
        </Button>
      </div>

      {dialog === 'disable' && (
        <DisableDialog
          organisation={organisation}
          onClose={closeDialog}
          loading={access.isPending}
          error={access.error}
          onConfirm={() =>
            access.mutate('disable', {
              onSuccess: () => {
                closeDialog();
                toast.success(t('platform.detail.disabledToast'));
              },
            })
          }
        />
      )}
      {dialog === 'delete' && (
        <DeleteDialog
          organisation={organisation}
          onClose={closeDialog}
          loading={deletion.isPending}
          error={deletion.error}
          onConfirm={() =>
            deletion.mutate(undefined, {
              onSuccess: () => {
                toast.success(t('platform.delete.done', { name: organisation.name }));
                void navigate(ROUTES.adminOrganisations, { replace: true });
              },
            })
          }
        />
      )}
    </Card>
  );
}
