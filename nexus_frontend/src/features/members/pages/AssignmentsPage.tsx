import { BriefcaseBusiness, Plus, UsersRound } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { t } from '@/locales';
import { configurationPath } from '@/shared/config/routes';
import { DEMO_COMMISSIONS, DEMO_MANDATE_YEAR } from '@/shared/demo';
import { fullName } from '@/shared/lib/fullName';
import { Avatar } from '@/shared/ui/Avatar';
import { Badge } from '@/shared/ui/Badge';
import { Button } from '@/shared/ui/Button';
import { Card } from '@/shared/ui/Card';
import { Eyebrow } from '@/shared/ui/Eyebrow';
import { Field } from '@/shared/ui/Field';
import { PageHeader } from '@/shared/ui/PageHeader';
import { SecretariatOnly } from '@/shared/ui/SecretariatOnly';
import { Select } from '@/shared/ui/Select';
import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { DEMO_COMMISSION_OFFICERS, DEMO_MEMBERS, DEMO_PROJECT_LEAD_IDS } from '../demo';

/** Seuls les comptes actifs peuvent recevoir une casquette. */
const ACTIVE_MEMBERS = DEMO_MEMBERS.filter((member) => member.status === 'active');

/** Affectations du mandat (maquette 33) : Directeurs de projet et Officiers des commissions. */
export function AssignmentsPage() {
  return (
    <SecretariatOnly>
      <div className="space-y-6">
        <PageHeader
          eyebrow={<Eyebrow>{t('supervision.eyebrow')}</Eyebrow>}
          title={t('pages.assignments')}
          description={t('assignments.description')}
          actions={<Badge>{t('assignments.mandate', { year: DEMO_MANDATE_YEAR })}</Badge>}
        />
        <div className="grid items-start gap-4 lg:grid-cols-2">
          <ProjectLeadsCard />
          <CommissionsCard />
        </div>
      </div>
    </SecretariatOnly>
  );
}

function SectionCard({
  icon: Icon,
  title,
  children,
}: {
  icon: LucideIcon;
  title: string;
  children: ReactNode;
}) {
  return (
    <Card className="space-y-5">
      <div className="flex items-center gap-3">
        <span className="grid size-10 place-items-center rounded-lg border border-primary/30 bg-primary-soft text-primary-text">
          <Icon className="size-5" aria-hidden />
        </span>
        <h2 className="text-2xl font-semibold">{title}</h2>
      </div>
      {children}
    </Card>
  );
}

function ProjectLeadsCard() {
  // Démo : la liste se modifie dans la page, sans enregistrement.
  const [leadIds, setLeadIds] = useState(DEMO_PROJECT_LEAD_IDS);
  const [selected, setSelected] = useState('');
  const candidates = ACTIVE_MEMBERS.filter((member) => !leadIds.includes(member.id));
  const leads = ACTIVE_MEMBERS.filter((member) => leadIds.includes(member.id));

  function declare() {
    if (!selected) return;
    setLeadIds((current) => [...current, Number(selected)]);
    setSelected('');
  }

  return (
    <SectionCard icon={BriefcaseBusiness} title={t('assignments.projectLeads')}>
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
        <Field label={t('assignments.chooseMember')} className="flex-1">
          {(control) => (
            <Select
              value={selected}
              onChange={(event) => setSelected(event.target.value)}
              {...control}
            >
              <option value="">{t('assignments.select')}</option>
              {candidates.map((member) => (
                <option key={member.id} value={member.id}>
                  {fullName(member)}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Button onClick={declare} disabled={!selected}>
          <Plus className="size-4" aria-hidden />
          {t('assignments.declare')}
        </Button>
      </div>

      {leads.length === 0 ? (
        <p className="text-sm text-muted">{t('assignments.noProjectLead')}</p>
      ) : (
        <ul className="divide-y divide-border">
          {leads.map((member) => (
            <li key={member.id} className="flex items-center justify-between gap-3 py-3">
              <span className="flex min-w-0 items-center gap-3">
                <Avatar name={fullName(member)} size="sm" />
                <span className="truncate font-semibold">{fullName(member)}</span>
              </span>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setLeadIds((current) => current.filter((id) => id !== member.id))}
              >
                {t('assignments.remove')}
              </Button>
            </li>
          ))}
        </ul>
      )}
    </SectionCard>
  );
}

function CommissionsCard() {
  return (
    <SectionCard icon={UsersRound} title={t('assignments.commissions')}>
      {DEMO_COMMISSIONS.map((commission) => (
        <Field key={commission.id} label={commission.name}>
          {(control) => (
            <Select defaultValue={DEMO_COMMISSION_OFFICERS[commission.id] ?? ''} {...control}>
              <option value="">{t('assignments.unassigned')}</option>
              {ACTIVE_MEMBERS.map((member) => (
                <option key={member.id} value={member.id}>
                  {fullName(member)}
                </option>
              ))}
            </Select>
          )}
        </Field>
      ))}
      <p className="text-xs text-muted">
        {t('assignments.catalogHint')}{' '}
        <Link
          to={configurationPath('commissions')}
          className="font-semibold text-primary-text hover:underline"
        >
          {t('assignments.manageCommissions')}
        </Link>
      </p>
    </SectionCard>
  );
}
