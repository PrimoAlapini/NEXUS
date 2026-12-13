import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react';
import { useState, type KeyboardEvent } from 'react';
import { t } from '@/locales';
import { Button } from '@/shared/ui/Button';
import { Field } from '@/shared/ui/Field';
import { Input } from '@/shared/ui/Input';
import { isDuplicateName, newCommissionKey, type DraftCommission } from '../commissions';

interface CommissionsEditorProps {
  commissions: DraftCommission[];
  onChange: (next: DraftCommission[]) => void;
}

/**
 * Liste des commissions d'un mandat : ajouter, renommer, réordonner, supprimer.
 * Sert à l'onglet Commissions de la configuration et à l'onboarding.
 * Pas de <form> ici : l'éditeur peut se trouver dans le formulaire d'une page.
 */
export function CommissionsEditor({ commissions, onChange }: CommissionsEditorProps) {
  const [name, setName] = useState('');
  const trimmed = name.trim();
  const duplicate = trimmed !== '' && isDuplicateName(commissions, trimmed);

  function add() {
    if (!trimmed || duplicate) return;
    onChange([...commissions, { key: newCommissionKey(), name: trimmed }]);
    setName('');
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key !== 'Enter') return;
    event.preventDefault();
    add();
  }

  function rename(key: string, value: string) {
    onChange(
      commissions.map((commission) =>
        commission.key === key ? { ...commission, name: value } : commission,
      ),
    );
  }

  function move(index: number, offset: -1 | 1) {
    const target = index + offset;
    const current = commissions[index];
    const other = commissions[target];
    if (!current || !other) return;
    const next = [...commissions];
    next[index] = other;
    next[target] = current;
    onChange(next);
  }

  function remove(key: string) {
    onChange(commissions.filter((commission) => commission.key !== key));
  }

  return (
    <div className="space-y-4">
      {commissions.length > 0 && (
        <ol className="divide-y divide-border rounded-xl border border-border">
          {commissions.map((commission, index) => {
            const invalid =
              commission.name.trim() === '' ||
              isDuplicateName(commissions, commission.name, commission.key);
            return (
              <li key={commission.key} className="flex items-center gap-1.5 px-3 py-2">
                <span className="w-6 shrink-0 text-right text-sm text-muted tabular-nums">
                  {index + 1}
                </span>
                <Input
                  value={commission.name}
                  onChange={(event) => rename(commission.key, event.target.value)}
                  aria-label={t('configuration.commissions.nameOf', { position: index + 1 })}
                  aria-invalid={invalid || undefined}
                  className="h-10 flex-1"
                />
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => move(index, -1)}
                  disabled={index === 0}
                  aria-label={t('configuration.commissions.moveUp')}
                  title={t('configuration.commissions.moveUp')}
                >
                  <ArrowUp className="size-4" aria-hidden />
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => move(index, 1)}
                  disabled={index === commissions.length - 1}
                  aria-label={t('configuration.commissions.moveDown')}
                  title={t('configuration.commissions.moveDown')}
                >
                  <ArrowDown className="size-4" aria-hidden />
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => remove(commission.key)}
                  aria-label={t('configuration.commissions.remove')}
                  title={t('configuration.commissions.remove')}
                >
                  <Trash2 className="size-4" aria-hidden />
                </Button>
              </li>
            );
          })}
        </ol>
      )}

      <div className="flex flex-col gap-2 sm:flex-row sm:items-start">
        <Field
          label={t('configuration.commissions.name')}
          error={duplicate ? t('configuration.commissions.duplicate') : undefined}
          className="flex-1"
        >
          {(control) => (
            <Input
              value={name}
              onChange={(event) => setName(event.target.value)}
              onKeyDown={handleKeyDown}
              placeholder={t('configuration.commissions.namePlaceholder')}
              maxLength={100}
              {...control}
            />
          )}
        </Field>
        <Button
          variant="secondary"
          onClick={add}
          disabled={!trimmed || duplicate}
          className="sm:mt-7"
        >
          <Plus className="size-4" aria-hidden />
          {t('configuration.commissions.add')}
        </Button>
      </div>
    </div>
  );
}
