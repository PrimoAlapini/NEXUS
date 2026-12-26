import { Plus, Search, SearchX } from 'lucide-react';
import { useCallback, useDeferredValue, useState } from 'react';
import { toast } from 'sonner';
import { t } from '@/locales';
import { errorMessage } from '@/shared/api';
import { isOrgAdmin, type AccountStatus } from '@/shared/domain';
import { useCurrentOrganisation, useCurrentUser } from '@/shared/session';
import { Alert } from '@/shared/ui/Alert';
import { Avatar } from '@/shared/ui/Avatar';
import { Badge, type BadgeTone } from '@/shared/ui/Badge';
import { Button } from '@/shared/ui/Button';
import { EmptyState } from '@/shared/ui/EmptyState';
import { Eyebrow } from '@/shared/ui/Eyebrow';
import { Input } from '@/shared/ui/Input';
import { PageHeader } from '@/shared/ui/PageHeader';
import { QueryState } from '@/shared/ui/QueryState';
import { useMemberAction, useMembers, type MemberAction } from '../api';
import { DeleteDialog, InviteDialog, RolesDialog } from '../components/MemberDialogs';
import { memberName, type Member } from '../types';

const STATUS_TONES: Record<AccountStatus, BadgeTone> = {
  active: 'neutral',
  invited: 'warning',
  disabled: 'danger',
};

const DONE = {
  resend: 'members.actions.resent',
  disable: 'members.actions.disabled',
  enable: 'members.actions.enabled',
} as const satisfies Record<Exclude<MemberAction, 'delete'>, string>;

/** Annuaire des membres (maquette 29). Le SG invite (31), modifie les rôles (30), désactive. */
export function MembersPage() {
  const user = useCurrentUser();
  const canManage = isOrgAdmin(user.roles);
  const organisationName = useCurrentOrganisation().name;

  const [search, setSearch] = useState('');
  const query = useDeferredValue(search.trim());
  const members = useMembers(query);
  const action = useMemberAction();

  const [editing, setEditing] = useState<Member | null>(null);
  const [deleting, setDeleting] = useState<Member | null>(null);
  const [inviting, setInviting] = useState(false);
  const [invited, setInvited] = useState<string | null>(null);
  const closeEditing = useCallback(() => setEditing(null), []);
  const closeDeleting = useCallback(() => setDeleting(null), []);
  const closeInviting = useCallback(() => setInviting(false), []);

  function run(kind: Exclude<MemberAction, 'delete'>, member: Member) {
    action.mutate(
      { action: kind, id: member.id },
      {
        onSuccess: () => toast.success(t(DONE[kind], { name: memberName(member) })),
        onError: (error) => toast.error(errorMessage(error)),
      },
    );
  }

  const busy = (member: Member) => action.isPending && action.variables?.id === member.id;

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
          maxLength={100}
          className="pl-9"
        />
      </div>

      <QueryState query={members}>
        {(list) =>
          list.length === 0 ? (
            <EmptyState
              icon={SearchX}
              title={t('members.noResultTitle')}
              description={t('members.noResultDescription')}
            />
          ) : (
            <ul className="divide-y divide-border rounded-2xl border border-border bg-surface px-4">
              {list.map((member) => {
                const isSelf = member.id === user.id;
                const name = memberName(member);
                return (
                  <li
                    key={member.id}
                    className="flex flex-col gap-3 py-4 md:flex-row md:items-center md:justify-between"
                  >
                    <div className="flex min-w-0 items-start gap-3">
                      <Avatar name={name} />
                      <div className="min-w-0 space-y-1.5">
                        <div className="min-w-0">
                          <p className="font-semibold break-words">
                            {name}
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
                      {canManage && !isSelf && (
                        <>
                          {member.status === 'invited' ? (
                            <Button
                              variant="secondary"
                              size="sm"
                              loading={busy(member) && action.variables?.action === 'resend'}
                              onClick={() => run('resend', member)}
                            >
                              {t('members.actions.resend')}
                            </Button>
                          ) : (
                            <Button
                              variant="secondary"
                              size="sm"
                              loading={busy(member) && action.variables?.action !== 'resend'}
                              onClick={() =>
                                run(member.status === 'disabled' ? 'enable' : 'disable', member)
                              }
                            >
                              {member.status === 'disabled'
                                ? t('members.actions.enable')
                                : t('members.actions.disable')}
                            </Button>
                          )}
                          <Button variant="secondary" size="sm" onClick={() => setEditing(member)}>
                            {t('members.actions.editRoles')}
                          </Button>
                          <Button variant="ghost" size="sm" onClick={() => setDeleting(member)}>
                            {member.status === 'invited'
                              ? t('members.actions.cancelInvitation')
                              : t('members.actions.delete')}
                          </Button>
                        </>
                      )}
                      {canManage && isSelf && (
                        <Button variant="secondary" size="sm" onClick={() => setEditing(member)}>
                          {t('members.actions.editRoles')}
                        </Button>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )
        }
      </QueryState>

      {editing && <RolesDialog member={editing} onClose={closeEditing} />}
      {deleting && <DeleteDialog member={deleting} onClose={closeDeleting} />}
      {inviting && (
        <InviteDialog
          onClose={closeInviting}
          onInvited={(email) => {
            setInvited(email);
            setInviting(false);
          }}
        />
      )}
    </div>
  );
}
