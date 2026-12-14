import { ArrowRight } from 'lucide-react';
import type { FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { t } from '@/locales';
import { documentPath } from '@/shared/config/routes';
import { DEMO_COMMISSIONS } from '@/shared/demo';
import type { Commission, DocumentType } from '@/shared/domain';
import { Button } from '@/shared/ui/Button';
import { Card } from '@/shared/ui/Card';
import { Field } from '@/shared/ui/Field';
import { Input } from '@/shared/ui/Input';
import { Select } from '@/shared/ui/Select';
import { DOCUMENT_TYPE_ICONS } from '@/shared/ui/documentTypes';
import { DEMO_NEW_DOCUMENT_ID, DEMO_PROJECTS } from '../demo';

interface ContextFormProps {
  type: Exclude<DocumentType, 'PRO'>;
  organisationName: string;
  /** Commissions attribuées au compte pour le mandat courant. */
  commissions: readonly Commission[];
}

/**
 * Contexte du document avant le questionnaire (maquettes 07 à 09). Les champs dépendent du type :
 * projet et date (DPJ), commission et mois (RMC), projet et période (RPJ).
 * Le DPJ propose les commissions du mandat actif ; le rapport mensuel, seulement celles de l'officier.
 */
export function ContextForm({ type, organisationName, commissions }: ContextFormProps) {
  const navigate = useNavigate();
  const Icon = DOCUMENT_TYPE_ICONS[type];

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    navigate(documentPath(DEMO_NEW_DOCUMENT_ID, 'questionnaire'));
  }

  /** `choices` : commissions proposées. `optional` : ajoute « Aucune ». */
  const commissionSelect = (choices: readonly Commission[], optional: boolean) => (
    <Field label={t('documents.start.commission')} optional={optional}>
      {(control) => (
        <Select defaultValue={optional ? '' : choices[0]?.id} {...control}>
          {optional && <option value="">{t('documents.start.noCommission')}</option>}
          {choices.map((commission) => (
            <option key={commission.id} value={commission.id}>
              {commission.name}
            </option>
          ))}
        </Select>
      )}
    </Field>
  );

  return (
    <Card>
      <form onSubmit={handleSubmit} className="space-y-5" noValidate>
        <div className="flex items-center gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-lg border border-primary/30 bg-primary-soft text-primary-text">
            <Icon className="size-5" aria-hidden />
          </span>
          <div>
            <h2 className="text-2xl font-semibold">{t('documents.start.context')}</h2>
            <p className="text-sm text-muted">{organisationName}</p>
          </div>
        </div>

        {type === 'DPJ' && (
          <>
            <Field label={t('documents.start.projectName')}>
              {(control) => (
                <Input placeholder={t('documents.start.projectNamePlaceholder')} {...control} />
              )}
            </Field>
            <Field label={t('documents.start.plannedDate')}>
              {(control) => <Input type="date" defaultValue="2026-12-12" {...control} />}
            </Field>
            {commissionSelect(DEMO_COMMISSIONS, true)}
          </>
        )}

        {type === 'RMC' && (
          <>
            {commissionSelect(commissions, false)}
            <Field label={t('documents.start.month')}>
              {(control) => <Input type="month" defaultValue="2026-11" {...control} />}
            </Field>
          </>
        )}

        {type === 'RPJ' && (
          <>
            <Field label={t('documents.start.project')}>
              {(control) => (
                <Select {...control}>
                  {DEMO_PROJECTS.map((name) => (
                    <option key={name}>{name}</option>
                  ))}
                </Select>
              )}
            </Field>
            <Field label={t('documents.start.period')}>
              {(control) => (
                <Input placeholder={t('documents.start.periodPlaceholder')} {...control} />
              )}
            </Field>
          </>
        )}

        <Button type="submit">
          {t('documents.start.submit')}
          <ArrowRight className="size-4" aria-hidden />
        </Button>
      </form>
    </Card>
  );
}
