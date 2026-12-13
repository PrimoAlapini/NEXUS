import { Building2, CalendarDays, FileText, UsersRound, type LucideIcon } from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import { t } from '@/locales';
import { DEMO_ORGANISATION, useDemoProfile } from '@/shared/demo';
import { cn } from '@/shared/lib/cn';
import { Badge } from '@/shared/ui/Badge';
import { Eyebrow } from '@/shared/ui/Eyebrow';
import { PageHeader } from '@/shared/ui/PageHeader';
import { SecretariatOnly } from '@/shared/ui/SecretariatOnly';
import { CommissionsTab } from '../components/CommissionsTab';
import { IdentityTab } from '../components/IdentityTab';
import { MandatesTab } from '../components/MandatesTab';
import { TemplatesTab } from '../components/TemplatesTab';

const TABS = ['identite', 'mandats', 'commissions', 'modeles'] as const;
type Tab = (typeof TABS)[number];

const TAB_ICONS: Record<Tab, LucideIcon> = {
  identite: Building2,
  mandats: CalendarDays,
  commissions: UsersRound,
  modeles: FileText,
};

/** Configuration de l'organisation (maquettes 34 à 37, plus les commissions), réservée au SG. */
export function ConfigurationPage() {
  return (
    <SecretariatOnly>
      <Configuration />
    </SecretariatOnly>
  );
}

function Configuration() {
  const { user } = useDemoProfile();
  const organisation = user.organisation ?? DEMO_ORGANISATION;
  // L'onglet est dans l'adresse (?onglet=…) pour pouvoir partager un lien direct.
  const [params, setParams] = useSearchParams();
  const raw = params.get('onglet');
  const tab: Tab = TABS.includes(raw as Tab) ? (raw as Tab) : 'identite';

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={<Eyebrow>{t('members.eyebrow')}</Eyebrow>}
        title={t('configuration.title')}
        description={t('configuration.description', { organisation: organisation.name })}
        actions={
          <Badge>
            <Building2 className="size-3.5" aria-hidden />
            {organisation.code}
          </Badge>
        }
      />

      <div role="tablist" className="flex gap-1 overflow-x-auto border-b border-border">
        {TABS.map((value) => {
          const Icon = TAB_ICONS[value];
          const selected = value === tab;
          return (
            <button
              key={value}
              type="button"
              role="tab"
              aria-selected={selected}
              onClick={() => setParams({ onglet: value }, { replace: true })}
              className={cn(
                '-mb-px inline-flex shrink-0 items-center gap-2 border-b-2 px-3 py-2.5 text-sm transition',
                selected
                  ? 'border-primary font-semibold text-foreground'
                  : 'border-transparent text-muted hover:text-foreground',
              )}
            >
              <Icon className="size-4" aria-hidden />
              {t(`configuration.tabs.${value}`)}
            </button>
          );
        })}
      </div>

      <div role="tabpanel">
        {tab === 'identite' && <IdentityTab />}
        {tab === 'mandats' && <MandatesTab />}
        {tab === 'commissions' && <CommissionsTab />}
        {tab === 'modeles' && <TemplatesTab organisationName={organisation.name} />}
      </div>
    </div>
  );
}
