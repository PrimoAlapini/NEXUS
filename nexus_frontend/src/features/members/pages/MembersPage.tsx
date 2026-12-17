import { Plus, Search, SearchX } from 'lucide-react';
import { useState } from 'react';
import { t } from '@/locales';
import { fullName } from '@/shared/lib/fullName';
import { useCurrentOrganisation, useCurrentUser } from '@/shared/session';
import { isOrgAdmin, type AccountStatus } from '@/shared/domain';
import { Alert } from '@/shared/ui/Alert';
import { Avatar } from '@/shared/ui/Avatar';
import { Badge, type BadgeTone } from '@/shared/ui/Badge';
import { Button } from '@/shared/ui/Button';
import { EmptyState } from '@/shared/ui/EmptyState';
import { Eyebrow } from '@/shared/ui/Eyebrow';
import { Input } from '@/shared/ui/Input';
import { PageHeader } from '@/shared/ui/PageHeader';
import { InviteDialog, RolesDialog } from '../components/MemberDialogs';
import { DEMO_MEMBERS, type Member } from '../demo';

const STATUS_TONES: Record<AccountStatus, BadgeTone> = {
  active: 'neutral',
  invited: 'warning',
  disabled: 'danger',
};

/** Annuaire des membres (maquette 29). Le SG invite (31), modifie les rôles (30), désactive. */
export function MembersPage() {
  const user = useCurrentUser();
  const canManage = isOrgAdmin(user.roles);
  const organisationName = useCurrentOrganisation().name;

  // Démo : les changements de statut et l'invitation restent dans la page.
  const [statuses, setStatuses] = useState<Record<number, AccountStatus>>({});
  const [search, setSearch] = useState('');
  const [editing, setEditing] = useState<Member | null>(null);
  const [inviting, setInviting] = useState(false);
  const [invited, setInvited] = useState<string | null>(null);

  const query = search.trim().toLowerCase();
  const members = DEMO_MEMBERS.map((member) => ({
    ...member,
    status: statuses[member.id] ?? member.status,
  })).filter(
    (member) =>
      !query ||
      fullName(member).toLowerCase().includes(query) ||
      member.email.toLowerCase().includes(query),
  );

  function toggleStatus(member: Member) {
    setStatuses((current) => ({
      ...current,
      [member.id]: member.status === 'disabled' ? 'active' : 'disabled',
    }));
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={<Eyebrow>{t('members.eyebrow')}</Eyebrow>}
        title={t('pages.members')}
        description={t('members.description', { organisation: organisationName })}
        actions={
          canManage && (
            <Button onClick={() => setInviting(true)}>
              <Plus className="size-4" aria-hidden />
              {t('members.invite.title')}
            </Button>
          )
        }
      />

      {invited && (
        <Alert tone="success" title={t('members.invite.sentTitle')}>
          {t('members.invite.sentDescription', { email: invited })}
        </Alert>
      )}

      <div className="relative">
        <Search
          className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted"
          aria-hidden
        />
        <Input
          type="search"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder={t('members.searchPlaceholder')}
          aria-label={t('common.search')}
          className="pl-9"
        />
      </div>

      {members.length === 0 ? (
        <EmptyState
          icon={SearchX}
          title={t('members.noResultTitle')}
          description={t('members.noResultDescription')}
        />
      ) : (
        <ul className="divide-y divide-border rounded-2xl border border-border bg-surface px-4">
          {members.map((member) => {
            const isSelf = member.id === user.id;
            return (
              <li
                key={member.id}
                className="flex flex-col gap-3 py-4 md:flex-row md:items-center md:justify-between"
              >
                <div className="flex min-w-0 items-start gap-3">
                  <Avatar name={fullName(member)} />
                  <div className="min-w-0 space-y-1.5">
                    <div>
                      <p className="font-semibold">
                        {fullName(member)}
                        {isSelf && (
                          <span className="ml-2 text-sm font-normal text-muted">
                            {t('members.you')}
                          </span>
                        )}
                      </p>
                      <p className="truncate text-sm text-muted">{member.email}</p>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {member.roles.map((role) => (
                        <Badge key={role} tone={role === 'member' ? 'neutral' : 'primary'}>
                          {t(`roles.${role}`)}
                        </Badge>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 md:justify-end">
                  <Badge tone={STATUS_TONES[member.status]} dot>
                    {t(`members.status.${member.status}`)}
                  </Badge>
                  {canManage && !isSelf && member.status === 'invited' && (
                    <Button variant="secondary" size="sm">
                      {t('members.actions.resend')}
                    </Button>
                  )}
                  {canManage && !isSelf && member.status !== 'invited' && (
                    <>
                      <Button variant="secondary" size="sm" onClick={() => setEditing(member)}>
                        {t('members.actions.editRoles')}
                      </Button>
                      <Button variant="secondary" size="sm" onClick={() => toggleStatus(member)}>
                        {member.status === 'disabled'
                          ? t('members.actions.enable')
                          : t('members.actions.disable')}
                      </Button>
                    </>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <RolesDialog member={editing} onClose={() => setEditing(null)} />
      <InviteDialog
        open={inviting}
        onClose={() => setInviting(false)}
        onInvited={(email) => {
          setInvited(email);
          setInviting(false);
        }}
      />
    </div>
  );
}
