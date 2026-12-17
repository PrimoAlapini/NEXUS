import { Mail } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { t } from '@/locales';
import { fullName } from '@/shared/lib/fullName';
import { isOrgAdmin } from '@/shared/domain';
import { Button } from '@/shared/ui/Button';
import { Checkbox } from '@/shared/ui/Checkbox';
import { Dialog } from '@/shared/ui/Dialog';
import { Field } from '@/shared/ui/Field';
import { Input } from '@/shared/ui/Input';
import type { Member } from '../demo';

/**
 * Modifier les rôles d'un membre (maquette 30). Seul le rôle de SG se donne ici :
 * Officier et Directeur de projet dépendent du mandat et se règlent dans Affectations.
 */
export function RolesDialog({ member, onClose }: { member: Member | null; onClose: () => void }) {
  return (
    <Dialog
      open={member !== null}
      onClose={onClose}
      title={t('members.roles.title')}
      footer={<Button onClick={onClose}>{t('members.roles.save')}</Button>}
    >
      {member && (
        <div className="space-y-4">
          <p className="font-semibold">{fullName(member)}</p>
          <Checkbox
            key={member.id}
            label={t('roles.org_admin')}
            hint={t('members.roles.orgAdminHint')}
            defaultChecked={isOrgAdmin(member.roles)}
          />
          <p className="text-xs text-muted">{t('members.roles.mandateHint')}</p>
        </div>
      )}
    </Dialog>
  );
}

interface InviteDialogProps {
  open: boolean;
  onClose: () => void;
  /** Démo : l'adresse invitée, affichée ensuite dans la page. */
  onInvited: (email: string) => void;
}

/** Inviter un membre par e-mail (maquette 31). Le compte s'active depuis le lien reçu. */
export function InviteDialog({ open, onClose, onInvited }: InviteDialogProps) {
  const [email, setEmail] = useState('');

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    onInvited(email.trim());
    setEmail('');
  }

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={t('members.invite.title')}
      description={t('members.invite.description')}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <Field label={t('members.invite.email')}>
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
        <Checkbox label={t('roles.org_admin')} hint={t('members.roles.orgAdminHint')} />
        <div className="flex flex-col-reverse gap-2 border-t border-border pt-4 sm:flex-row sm:justify-end">
          <Button variant="secondary" onClick={onClose}>
            {t('common.cancel')}
          </Button>
          <Button type="submit" disabled={!email.trim()}>
            <Mail className="size-4" aria-hidden />
            {t('members.invite.submit')}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
