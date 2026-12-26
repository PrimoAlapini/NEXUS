import { useQueryClient } from '@tanstack/react-query';
import { Check, Copy, UsersRound } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { t } from '@/locales';
import { errorMessage } from '@/shared/api';
import { ROUTES } from '@/shared/config/routes';
import { Alert } from '@/shared/ui/Alert';
import { Badge } from '@/shared/ui/Badge';
import { Button } from '@/shared/ui/Button';
import { Field } from '@/shared/ui/Field';
import { Select } from '@/shared/ui/Select';
import { commissionsQuery, useCommissions, useMandates, useSaveCommissions } from '../api';
import { areCommissionsValid, copyDrafts, toDrafts, type DraftCommission } from '../commissions';
import type { Mandate } from '../types';
import { CommissionsEditor } from './CommissionsEditor';
import { QueryState } from '@/shared/ui/QueryState';
import { SectionCard } from './SectionCard';

/**
 * Commissions de chaque mandat, créées par le SG : leur nombre et leurs noms varient d'une
 * organisation à l'autre et d'un mandat à l'autre. Les officiers se désignent dans Affectations.
 */
export function CommissionsTab() {
  return (
    <QueryState query={useMandates()}>
      {(mandates) =>
        mandates.length === 0 ? (
          <Alert tone="warning">{t('configuration.mandates.none')}</Alert>
        ) : (
          <MandateCommissions mandates={mandates} />
        )
      }
    </QueryState>
  );
}

/** Mandat qui précède celui-ci dans le temps (source de la recopie). */
function previousMandate(mandates: Mandate[], mandate: Mandate): Mandate | undefined {
  return mandates
    .filter((other) => other.startDate < mandate.startDate)
    .sort((a, b) => b.startDate.localeCompare(a.startDate))[0];
}

function MandateCommissions({ mandates }: { mandates: Mandate[] }) {
  const fallback = mandates.find((mandate) => mandate.isActive) ?? mandates[0];
  const [mandateId, setMandateId] = useState(fallback?.id);
  const mandate = mandates.find((item) => item.id === mandateId) ?? fallback;
  const query = useCommissions(mandate?.id);

  if (!mandate) return null;

  return (
    <SectionCard
      icon={UsersRound}
      title={t('configuration.commissions.title')}
      description={t('configuration.commissions.description')}
    >
      <Field label={t('configuration.commissions.mandate')} className="sm:max-w-xs">
        {(control) => (
          <Select
            value={mandate.id}
            onChange={(event) => setMandateId(Number(event.target.value))}
            {...control}
          >
            {mandates.map((item) => (
              <option key={item.id} value={item.id}>
                {item.isActive
                  ? t('configuration.commissions.activeOption', { name: item.name })
                  : item.name}
              </option>
            ))}
          </Select>
        )}
      </Field>

      <QueryState query={query}>
        {(saved) => (
          // `key` : repart de la liste enregistrée à chaque changement de mandat.
          <CommissionsForm
            key={mandate.id}
            mandate={mandate}
            previous={previousMandate(mandates, mandate)}
            initial={toDrafts(saved)}
          />
        )}
      </QueryState>
    </SectionCard>
  );
}

interface CommissionsFormProps {
  mandate: Mandate;
  previous: Mandate | undefined;
  initial: DraftCommission[];
}

function CommissionsForm({ mandate, previous, initial }: CommissionsFormProps) {
  const queryClient = useQueryClient();
  const [commissions, setCommissions] = useState(initial);
  const save = useSaveCommissions(mandate.id);
  const [copying, setCopying] = useState(false);
  const [copyError, setCopyError] = useState<unknown>(null);
  const valid = areCommissionsValid(commissions);

  function update(next: DraftCommission[]) {
    save.reset();
    setCommissions(next);
  }

  async function copyPrevious() {
    if (!previous) return;
    setCopying(true);
    setCopyError(null);
    try {
      update(copyDrafts(await queryClient.fetchQuery(commissionsQuery(previous.id))));
    } catch (error) {
      setCopyError(error);
    } finally {
      setCopying(false);
    }
  }

  return (
    <div className="space-y-5">
      <Badge>{t('configuration.commissions.count', { count: commissions.length })}</Badge>

      {commissions.length === 0 && (
        <div className="space-y-3 rounded-xl border border-dashed border-border p-4">
          <div className="space-y-1">
            <p className="font-semibold">{t('configuration.commissions.emptyTitle')}</p>
            <p className="text-sm text-muted">{t('configuration.commissions.emptyDescription')}</p>
          </div>
          {previous && previous.commissionCount > 0 && (
            <Button variant="secondary" onClick={() => void copyPrevious()} loading={copying}>
              <Copy className="size-4" aria-hidden />
              {t('configuration.commissions.copy', {
                count: previous.commissionCount,
                mandate: previous.name,
              })}
            </Button>
          )}
          {copyError != null && <Alert tone="danger">{errorMessage(copyError)}</Alert>}
        </div>
      )}

      <CommissionsEditor commissions={commissions} onChange={update} />

      {!valid && <Alert tone="warning">{t('configuration.commissions.invalid')}</Alert>}
      {save.error && <Alert tone="danger">{errorMessage(save.error)}</Alert>}
      {save.isSuccess && <Alert tone="success">{t('configuration.saved')}</Alert>}

      <div className="flex flex-col gap-3 border-t border-border pt-4 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm text-muted">
          {mandate.isActive
            ? t('configuration.commissions.officersHint')
            : t('configuration.commissions.inactiveHint')}{' '}
          {mandate.isActive && (
            <Link
              to={ROUTES.assignments}
              className="font-semibold text-primary-text hover:underline"
            >
              {t('configuration.commissions.officersLink')}
            </Link>
          )}
        </p>
        <Button
          onClick={() =>
            save.mutate(commissions, {
              // Les nouvelles commissions ont maintenant un identifiant.
              onSuccess: (saved) => setCommissions(toDrafts(saved)),
            })
          }
          disabled={!valid}
          loading={save.isPending}
          className="shrink-0"
        >
          <Check className="size-4" aria-hidden />
          {t('configuration.save')}
        </Button>
      </div>
    </div>
  );
}
