import { ArrowUpRight, Building2, Clock, Plus, PowerOff, Search, SearchX } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { t } from '@/locales';
import { adminOrganisationPath, ROUTES } from '@/shared/config/routes';
import { formatDate } from '@/shared/lib/format';
import { EmptyState } from '@/shared/ui/EmptyState';
import { Input } from '@/shared/ui/Input';
import { LoadError } from '@/shared/ui/LoadError';
import { PageHeader } from '@/shared/ui/PageHeader';
import { Select } from '@/shared/ui/Select';
import { Spinner } from '@/shared/ui/Spinner';
import { buttonClasses } from '@/shared/ui/styles';
import { useOrganisations } from '../api';
import { OrganisationStatusBadge } from '../components/OrganisationStatusBadge';
import { PLATFORM_STATUSES, type PlatformOrganisationStatus } from '../types';

const STAT_ICONS = { active: Building2, pending: Clock, disabled: PowerOff };
const COLUMNS = 'lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1.2fr)_7rem_9rem_8rem_1.5rem]';

/** Liste des organisations clientes (Super Admin). */
export function OrganisationsPage() {
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<PlatformOrganisationStatus | ''>('');

  const { data: all, error, isFetching, refetch } = useOrganisations();

  // La liste entière est chargée (les compteurs en ont besoin) : le filtre se fait ici.
  const query = search.trim().toLowerCase();
  const organisations = (all ?? []).filter(
    (organisation) =>
      (!status || organisation.status === status) &&
      (!query ||
        [
          organisation.name,
          organisation.code,
          organisation.sg?.name ?? '',
          organisation.sg?.email ?? '',
        ].some((value) => value.toLowerCase().includes(query))),
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title={t('pages.organisations')}
        description={t('platform.list.description')}
        actions={
          <Link to={ROUTES.adminNewOrganisation} className={buttonClasses()}>
            <Plus className="size-4" aria-hidden />
            {t('nav.newOrganisation')}
          </Link>
        }
      />

      {/* Compteurs */}
      <ul className="grid gap-3 sm:grid-cols-3">
        {PLATFORM_STATUSES.map((value) => {
          const Icon = STAT_ICONS[value];
          const count = all?.filter((o) => o.status === value).length ?? '–';
          return (
            <li
              key={value}
              className="flex items-center gap-4 rounded-2xl border border-border bg-surface p-4"
            >
              <span className="grid size-10 place-items-center rounded-lg bg-primary-soft text-primary-text">
                <Icon className="size-5" aria-hidden />
              </span>
              <span>
                <span className="block font-display text-3xl font-semibold">{count}</span>
                <span className="block text-sm text-muted">{t(`platform.stats.${value}`)}</span>
              </span>
            </li>
          );
        })}
      </ul>

      {/* Recherche et filtre */}
      <div className="flex flex-col gap-3 sm:flex-row">
        <label className="relative flex-1">
          <span className="sr-only">{t('common.search')}</span>
          <Search
            className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted"
            aria-hidden
          />
          <Input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder={t('platform.list.searchPlaceholder')}
            className="pl-9"
          />
        </label>
        <label className="sm:w-56">
          <span className="sr-only">{t('platform.list.statusFilter')}</span>
          <Select
            value={status}
            onChange={(event) => setStatus(event.target.value as PlatformOrganisationStatus | '')}
          >
            <option value="">{t('platform.list.allStatuses')}</option>
            {PLATFORM_STATUSES.map((value) => (
              <option key={value} value={value}>
                {t(`platform.status.${value}`)}
              </option>
            ))}
          </Select>
        </label>
      </div>

      {!all ? (
        error ? (
          <LoadError error={error} onRetry={() => void refetch()} loading={isFetching} />
        ) : (
          <div className="grid place-items-center py-16">
            <Spinner />
          </div>
        )
      ) : all.length === 0 ? (
        <EmptyState
          icon={Building2}
          title={t('platform.list.emptyTitle')}
          description={t('platform.list.emptyDescription')}
        />
      ) : organisations.length === 0 ? (
        <EmptyState
          icon={SearchX}
          title={t('platform.list.noResultTitle')}
          description={t('platform.list.noResultDescription')}
        />
      ) : (
        <div className="overflow-hidden rounded-2xl border border-border bg-surface">
          {/* En-têtes de colonnes (grand écran) */}
          <div
            className={`hidden gap-4 border-b border-border px-5 py-3 text-xs text-muted lg:grid ${COLUMNS}`}
          >
            <span>{t('platform.list.columnOrganisation')}</span>
            <span>{t('platform.list.columnSg')}</span>
            <span>{t('platform.list.columnMembers')}</span>
            <span>{t('platform.list.columnCreated')}</span>
            <span>{t('home.columnStatus')}</span>
          </div>
          <ul className="divide-y divide-border">
            {organisations.map((organisation) => (
              <li key={organisation.id}>
                <Link
                  to={adminOrganisationPath(organisation.id)}
                  className={`grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 px-5 py-4 transition hover:bg-surface-raised ${COLUMNS}`}
                >
                  <span className="min-w-0">
                    <span className="block truncate font-semibold">{organisation.name}</span>
                    <span className="block text-xs font-bold tracking-widest text-muted">
                      {organisation.code}
                    </span>
                  </span>
                  <span className="col-start-2 row-start-1 lg:hidden">
                    <OrganisationStatusBadge status={organisation.status} />
                  </span>
                  <span className="col-span-2 min-w-0 text-sm lg:col-span-1">
                    <span className="block truncate">
                      {organisation.sg?.name ?? t('platform.list.sgPending')}
                    </span>
                    <span className="block truncate text-xs text-muted">
                      {organisation.sg?.email}
                    </span>
                  </span>
                  <span className="text-sm text-muted">
                    {t(
                      organisation.members === 1
                        ? 'platform.list.oneMember'
                        : 'platform.list.members',
                      { count: organisation.members },
                    )}
                  </span>
                  <span className="hidden text-sm text-muted lg:block">
                    {formatDate(organisation.createdAt)}
                  </span>
                  <span className="hidden lg:block">
                    <OrganisationStatusBadge status={organisation.status} />
                  </span>
                  <ArrowUpRight className="hidden size-4 text-muted lg:block" aria-hidden />
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
