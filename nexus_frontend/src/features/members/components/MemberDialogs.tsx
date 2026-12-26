import { Mail, Trash2 } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { toast } from 'sonner';
import { t } from '@/locales';
import { errorMessage, toApiError } from '@/shared/api';
import { isOrgAdmin } from '@/shared/domain';
import { Alert } from '@/shared/ui/Alert';
import { Button } from '@/shared/ui/Button';
import { Checkbox } from '@/shared/ui/Checkbox';
import { Dialog } from '@/shared/ui/Dialog';
import { Field } from '@/shared/ui/Field';
import { Input } from '@/shared/ui/Input';
import { useInvite, useMemberAction, useSetOrgAdmin } from '../api';
import { memberName, type Member } from '../types';

/**
 * Modifier les rôles d'un membre (maquette 30). Seul le rôle de SG se donne ici :
 * Officier et Directeur de projet dépendent du mandat et se règlent dans Affectations.
 * Le composant est monté à l'ouverture : la case part de l'état actuel du membre.
 */
export function RolesDialog({ member, onClose }: { member: Member; onClose: () => void }) {
  const [orgAdmin, setOrgAdmin] = useState(isOrgAdmin(member.roles));
  const save = useSetOrgAdmin();

  function submit() {
    if (orgAdmin === isOrgAdmin(member.roles)) return onClose();
    save.mutate(
      { id: member.id, orgAdmin },
      {
        onSuccess: () => {
          toast.success(t('members.roles.saved', { name: memberName(member) }));
          onClose();
        },
      },
    );
  }

  return (
    <Dialog
      open
      onClose={onClose}
      title={t('members.roles.title')}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            {t('common.cancel')}
          </Button>
          <Button onClick={submit} loading={save.isPending}>
            {t('members.roles.save')}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <p className="font-semibold">{memberName(member)}</p>
        <Checkbox
          label={t('roles.org_admin')}
          hint={t('members.roles.orgAdminHint')}
          checked={orgAdmin}
          onChange={(event) => setOrgAdmin(event.target.checked)}
        />
        <p className="text-xs text-muted">{t('members.roles.mandateHint')}</p>
        {save.error && <Alert tone="danger">{errorMessage(save.error)}</Alert>}
      </div>
    </Dialog>
  );
}

interface InviteDialogProps {
  onClose: () => void;
  onInvited: (email: string) => void;
}

/** Inviter un membre par e-mail (maquette 31). Le compte s'active depuis le lien reçu. */
export function InviteDialog({ onClose, onInvited }: InviteDialogProps) {
  const [email, setEmail] = useState('');
  const [orgAdmin, setOrgAdmin] = useState(false);
  const invite = useInvite();
  const fieldErrors = invite.error ? toApiError(invite.error).fieldErrors : {};
  const emailError = fieldErrors['emails.0']?.[0];
  const otherError = invite.error && !emailError ? errorMessage(invite.error) : null;

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const address = email.trim();
    invite.mutate({ emails: [address], orgAdmin }, { onSuccess: () => onInvited(address) });
  }

  return (
    <Dialog
      open
      onClose={onClose}
      title={t('members.invite.title')}
      description={t('members.invite.description')}
    >
      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        <Field label={t('members.invite.email')} error={emailError}>
          {(control) => (
            <Input
              type="email"
              autoComplete="off"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="louise@exemple.fr"
              {...control}
            />
          )}
        </Field>
        <Checkbox
          label={t('roles.org_admin')}
          hint={t('members.roles.orgAdminHint')}
          checked={orgAdmin}
          onChange={(event) => setOrgAdmin(event.target.checked)}
        />
        {otherError && <Alert tone="danger">{otherError}</Alert>}
        <div className="flex flex-col-reverse gap-2 border-t border-border pt-4 sm:flex-row sm:justify-end">
          <Button variant="secondary" onClick={onClose}>
            {t('common.cancel')}
          </Button>
          <Button type="submit" disabled={!email.trim()} loading={invite.isPending}>
            <Mail className="size-4" aria-hidden />
            {t('members.invite.submit')}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

/** Supprimer un compte, ou annuler une invitation : confirmation obligatoire. */
export function DeleteDialog({ member, onClose }: { member: Member; onClose: () => void }) {
  const action = useMemberAction();
  const invited = member.status === 'invited';
  const name = memberName(member);

  function confirm() {
    action.mutate(
      { action: 'delete', id: member.id },
      {
        onSuccess: () => {
          toast.success(t(invited ? 'members.delete.cancelled' : 'members.delete.done', { name }));
          onClose();
        },
      },
    );
  }

  return (
    <Dialog
      open
      onClose={onClose}
      title={t(invited ? 'members.delete.cancelTitle' : 'members.delete.title')}
      description={t(invited ? 'members.delete.cancelDescription' : 'members.delete.description', {
        name,
      })}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            {t('common.cancel')}
          </Button>
          <Button variant="danger" onClick={confirm} loading={action.isPending}>
            <Trash2 className="size-4" aria-hidden />
            {t(invited ? 'members.delete.cancelConfirm' : 'members.delete.confirm')}
          </Button>
        </>
      }
    >
      {action.error && <Alert tone="danger">{errorMessage(action.error)}</Alert>}
    </Dialog>
  );
}
