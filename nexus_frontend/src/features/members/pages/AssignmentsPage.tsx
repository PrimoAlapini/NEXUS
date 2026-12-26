import { BriefcaseBusiness, CalendarX, Plus, UsersRound, type LucideIcon } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';
import { t } from '@/locales';
import { errorMessage } from '@/shared/api';
import { configurationPath } from '@/shared/config/routes';
import { useCurrentUser } from '@/shared/session';
import { Avatar } from '@/shared/ui/Avatar';
import { Badge } from '@/shared/ui/Badge';
import { Button } from '@/shared/ui/Button';
import { Card } from '@/shared/ui/Card';
import { EmptyState } from '@/shared/ui/EmptyState';
import { Eyebrow } from '@/shared/ui/Eyebrow';
import { Field } from '@/shared/ui/Field';
import { PageHeader } from '@/shared/ui/PageHeader';
import { QueryState } from '@/shared/ui/QueryState';
import { SecretariatOnly } from '@/shared/ui/SecretariatOnly';
import { Select } from '@/shared/ui/Select';
import { buttonClasses } from '@/shared/ui/styles';
import { useAddProjectLead, useAssignments, useRemoveProjectLead, useSetOfficer } from '../api';
import { memberName, type AssignableMember, type Assignments } from '../types';

/** Affectations du mandat actif (maquette 33) : Directeurs de projet et Officiers des commissions. */
export function AssignmentsPage() {
  const mandate = useCurrentUser().mandate;

  return (
    <SecretariatOnly>
      <div className="space-y-6">
        <PageHeader
          eyebrow={<Eyebrow>{t('supervision.eyebrow')}</Eyebrow>}
          title={t('pages.assignments')}
          description={t('assignments.description')}
          actions={mandate && <Badge>{t('assignments.mandate', { year: mandate.name })}</Badge>}
        />
        {mandate ? (
          <MandateAssignments mandateId={mandate.id} />
        ) : (
          <EmptyState
            icon={CalendarX}
            title={t('assignments.noMandateTitle')}
            description={t('assignments.noMandateDescription')}
            action={
              <Link to={configurationPath('mandats')} className={buttonClasses()}>
                {t('assignments.manageMandates')}
              </Link>
            }
          />
        )}
      </div>
    </SecretariatOnly>
  );
}

function MandateAssignments({ mandateId }: { mandateId: number }) {
  return (
    <QueryState query={useAssignments(mandateId)}>
      {(assignments) => (
        <div className="grid items-start gap-4 lg:grid-cols-2">
          <ProjectLeadsCard assignments={assignments} />
          <CommissionsCard assignments={assignments} />
        </div>
      )}
    </QueryState>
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
        <span className="grid size-10 shrink-0 place-items-center rounded-lg border border-primary/30 bg-primary-soft text-primary-text">
          <Icon className="size-5" aria-hidden />
        </span>
        <h2 className="text-2xl font-semibold">{title}</h2>
      </div>
      {children}
    </Card>
  );
}

/** « Hugo Lambert (désactivé) » pour un compte affecté qui n'est plus actif. */
function optionLabel(member: AssignableMember) {
  const name = memberName(member);
  return member.status === 'active' ? name : `${name} ${t('assignments.inactive')}`;
}

function ProjectLeadsCard({ assignments }: { assignments: Assignments }) {
  const [selected, setSelected] = useState('');
  const add = useAddProjectLead(assignments.mandateId);
  const remove = useRemoveProjectLead(assignments.mandateId);
  const leadIds = new Set(assignments.projectLeadIds);
  const candidates = assignments.members.filter(
    (member) => member.status === 'active' && !leadIds.has(member.id),
  );
  const leads = assignments.projectLeadIds
    .map((id) => assignments.members.find((member) => member.id === id))
    .filter((member) => member !== undefined);

  function declare() {
    const member = candidates.find((candidate) => candidate.id === Number(selected));
    if (!member) return;
    add.mutate(member.id, {
      onSuccess: () => {
        setSelected('');
        toast.success(t('assignments.declared', { name: memberName(member) }));
      },
      onError: (error) => toast.error(errorMessage(error)),
    });
  }

  return (
    <SectionCard icon={BriefcaseBusiness} title={t('assignments.projectLeads')}>
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
        <Field label={t('assignments.chooseMember')} className="min-w-0 flex-1">
          {(control) => (
            <Select
              value={selected}
              onChange={(event) => setSelected(event.target.value)}
              {...control}
            >
              <option value="">{t('assignments.select')}</option>
              {candidates.map((member) => (
                <option key={member.id} value={member.id}>
                  {memberName(member)}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Button onClick={declare} disabled={!selected} loading={add.isPending}>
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
                <Avatar name={memberName(member)} size="sm" />
                <span className="truncate font-semibold">{optionLabel(member)}</span>
              </span>
              <Button
                variant="secondary"
                size="sm"
                aria-label={t('assignments.removeNamed', { name: memberName(member) })}
                loading={remove.isPending && remove.variables === member.id}
                onClick={() =>
                  remove.mutate(member.id, {
                    onSuccess: () =>
                      toast.success(t('assignments.removed', { name: memberName(member) })),
                    onError: (error) => toast.error(errorMessage(error)),
                  })
                }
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

function CommissionsCard({ assignments }: { assignments: Assignments }) {
  const setOfficer = useSetOfficer(assignments.mandateId);

  function change(commission: Assignments['commissions'][number], value: string) {
    const userId = value ? Number(value) : null;
    setOfficer.mutate(
      { commissionId: commission.id, userId },
      {
        onSuccess: () => toast.success(t('assignments.officerSaved', { name: commission.name })),
        onError: (error) => toast.error(errorMessage(error)),
      },
    );
  }

  return (
    <SectionCard icon={UsersRound} title={t('assignments.commissions')}>
      {assignments.commissions.length === 0 && (
        <p className="text-sm text-muted">{t('assignments.noCommission')}</p>
      )}
      {assignments.commissions.map((commission) => {
        const pending =
          setOfficer.isPending && setOfficer.variables?.commissionId === commission.id;
        return (
          <Field key={commission.id} label={commission.name}>
            {(control) => (
              <Select
                value={commission.officerId ?? ''}
                disabled={pending}
                onChange={(event) => change(commission, event.target.value)}
                {...control}
              >
                <option value="">{t('assignments.unassigned')}</option>
                {assignments.members
                  .filter(
                    (member) => member.status === 'active' || member.id === commission.officerId,
                  )
                  .map((member) => (
                    <option key={member.id} value={member.id}>
                      {optionLabel(member)}
                    </option>
                  ))}
              </Select>
            )}
          </Field>
        );
      })}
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
