import { Check, Copy, UsersRound } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { t } from '@/locales';
import { ROUTES } from '@/shared/config/routes';
import { Alert } from '@/shared/ui/Alert';
import { Badge } from '@/shared/ui/Badge';
import { Button } from '@/shared/ui/Button';
import { Field } from '@/shared/ui/Field';
import { Select } from '@/shared/ui/Select';
import { areCommissionsValid, toDrafts, type DraftCommission } from '../commissions';
import {
  DEMO_ACTIVE_MANDATE,
  DEMO_COMMISSIONS_BY_MANDATE,
  DEMO_MANDATES,
  previousMandate,
} from '../demo';
import { CommissionsEditor } from './CommissionsEditor';
import { SectionCard } from './SectionCard';

/**
 * Commissions de chaque mandat, créées par le SG : leur nombre et leurs noms varient d'une
 * organisation à l'autre et d'un mandat à l'autre. Les officiers se désignent dans Affectations.
 */
export function CommissionsTab() {
  const [mandateName, setMandateName] = useState(DEMO_ACTIVE_MANDATE.name);
  // Démo : les listes de chaque mandat restent dans la page, sans enregistrement.
  const [byMandate, setByMandate] = useState<Record<string, DraftCommission[]>>(() =>
    Object.fromEntries(
      DEMO_MANDATES.map((mandate) => [
        mandate.name,
        toDrafts(DEMO_COMMISSIONS_BY_MANDATE[mandate.name] ?? []),
      ]),
    ),
  );
  const [saved, setSaved] = useState(false);

  const mandate = DEMO_MANDATES.find((item) => item.name === mandateName) ?? DEMO_ACTIVE_MANDATE;
  const isActive = mandate.name === DEMO_ACTIVE_MANDATE.name;
  const commissions = byMandate[mandate.name] ?? [];
  const previous = previousMandate(mandate);
  const previousCommissions = previous ? (byMandate[previous.name] ?? []) : [];
  const valid = areCommissionsValid(commissions);

  function update(next: DraftCommission[]) {
    setSaved(false);
    setByMandate((current) => ({ ...current, [mandate.name]: next }));
  }

  return (
    <SectionCard
      icon={UsersRound}
      title={t('configuration.commissions.title')}
      description={t('configuration.commissions.description')}
      aside={<Badge>{t('configuration.commissions.count', { count: commissions.length })}</Badge>}
    >
      <Field label={t('configuration.commissions.mandate')} className="sm:max-w-xs">
        {(control) => (
          <Select
            value={mandate.name}
            onChange={(event) => {
              setSaved(false);
              setMandateName(event.target.value);
            }}
            {...control}
          >
            {DEMO_MANDATES.map((item) => (
              <option key={item.name} value={item.name}>
                {item.name === DEMO_ACTIVE_MANDATE.name
                  ? t('configuration.commissions.activeOption', { name: item.name })
                  : item.name}
              </option>
            ))}
          </Select>
        )}
      </Field>

      {commissions.length === 0 && (
        <div className="space-y-3 rounded-xl border border-dashed border-border p-4">
          <div className="space-y-1">
            <p className="font-semibold">{t('configuration.commissions.emptyTitle')}</p>
            <p className="text-sm text-muted">{t('configuration.commissions.emptyDescription')}</p>
          </div>
          {previous && previousCommissions.length > 0 && (
            <Button variant="secondary" onClick={() => update(toDrafts(previousCommissions))}>
              <Copy className="size-4" aria-hidden />
              {t('configuration.commissions.copy', {
                count: previousCommissions.length,
                mandate: previous.name,
              })}
            </Button>
          )}
        </div>
      )}

      <CommissionsEditor commissions={commissions} onChange={update} />

      {!valid && <Alert tone="warning">{t('configuration.commissions.invalid')}</Alert>}
      {saved && <Alert tone="success">{t('configuration.saved')}</Alert>}

      <div className="flex flex-col gap-3 border-t border-border pt-4 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm text-muted">
          {isActive
            ? t('configuration.commissions.officersHint')
            : t('configuration.commissions.inactiveHint')}{' '}
          {isActive && (
            <Link
              to={ROUTES.assignments}
              className="font-semibold text-primary-text hover:underline"
            >
              {t('configuration.commissions.officersLink')}
            </Link>
          )}
        </p>
        <Button onClick={() => setSaved(true)} disabled={!valid} className="shrink-0">
          <Check className="size-4" aria-hidden />
          {t('configuration.save')}
        </Button>
      </div>
    </SectionCard>
  );
}
