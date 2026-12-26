import { ArrowRight } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { t } from '@/locales';
import { errorMessage, toApiError } from '@/shared/api';
import { documentPath } from '@/shared/config/routes';
import type { Commission, DocumentType } from '@/shared/domain';
import { Alert } from '@/shared/ui/Alert';
import { Button } from '@/shared/ui/Button';
import { Card } from '@/shared/ui/Card';
import { Field } from '@/shared/ui/Field';
import { Input } from '@/shared/ui/Input';
import { Select } from '@/shared/ui/Select';
import { DOCUMENT_TYPE_ICONS } from '@/shared/ui/documentTypes';
import { useCreateDocument, useMandateCommissions, useProjects } from '../api';
import type { NewDocumentInput } from '../types';

interface ContextFormProps {
  type: Exclude<DocumentType, 'PRO'>;
  organisationName: string;
  /** Mandat actif : ses commissions sont proposées pour un document de projet. */
  mandateId: number | undefined;
  /** Commissions dont le compte est l'officier (rapport mensuel). */
  officerCommissions: readonly Commission[];
  /** Pas de modèle actif pour ce type : la création est impossible. */
  disabled?: boolean;
}

/** Mois en cours, « 2026-12 » : valeur par défaut et limite du rapport mensuel. */
function currentMonth(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

/**
 * Contexte du document avant le questionnaire (maquettes 07 à 09). Les champs dépendent du type :
 * projet et date (DPJ), commission et mois (RMC), projet et période (RPJ).
 * Le DPJ propose les commissions du mandat actif ; le rapport mensuel, seulement celles de l'officier.
 */
export function ContextForm({
  type,
  organisationName,
  mandateId,
  officerCommissions,
  disabled = false,
}: ContextFormProps) {
  const navigate = useNavigate();
  const Icon = DOCUMENT_TYPE_ICONS[type];
  const create = useCreateDocument();
  const mandateCommissions = useMandateCommissions(type === 'DPJ' ? mandateId : undefined);
  const projects = useProjects(type === 'RPJ');

  const [title, setTitle] = useState('');
  const [plannedDate, setPlannedDate] = useState('');
  const [commissionId, setCommissionId] = useState(
    type === 'RMC' ? String(officerCommissions[0]?.id ?? '') : '',
  );
  const [month, setMonth] = useState(currentMonth);
  const [projectId, setProjectId] = useState('');
  const [periodLabel, setPeriodLabel] = useState('');

  const fieldErrors = create.error ? toApiError(create.error).fieldErrors : {};
  const errorOf = (field: string) => fieldErrors[field]?.[0];
  const generalError =
    create.error && Object.keys(fieldErrors).length === 0 ? errorMessage(create.error) : null;

  const projectList = projects.data ?? [];
  const noProject = type === 'RPJ' && projects.isSuccess && projectList.length === 0;
  const chosenProject = projectId || String(projectList[0]?.id ?? '');

  function input(): NewDocumentInput {
    switch (type) {
      case 'DPJ':
        return {
          type,
          title: title.trim(),
          plannedDate: plannedDate || null,
          commissionId: commissionId ? Number(commissionId) : null,
        };
      case 'RMC':
        return { type, commissionId: Number(commissionId), periodMonth: month };
      case 'RPJ':
        return { type, projectId: Number(chosenProject), periodLabel: periodLabel.trim() || null };
    }
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    create.mutate(input(), {
      onSuccess: (document) => void navigate(documentPath(document.id)),
    });
  }

  const commissionSelect = (choices: readonly Commission[], optional: boolean) => (
    <Field
      label={t('documents.start.commission')}
      optional={optional}
      error={errorOf('commissionId')}
    >
      {(control) => (
        <Select
          value={commissionId}
          onChange={(event) => setCommissionId(event.target.value)}
          {...control}
        >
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

  const incomplete =
    (type === 'DPJ' && !title.trim()) ||
    (type === 'RMC' && (!commissionId || !month)) ||
    (type === 'RPJ' && !chosenProject);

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
            <Field label={t('documents.start.projectName')} error={errorOf('title')}>
              {(control) => (
                <Input
                  value={title}
                  onChange={(event) => setTitle(event.target.value)}
                  maxLength={200}
                  placeholder={t('documents.start.projectNamePlaceholder')}
                  {...control}
                />
              )}
            </Field>
            <Field label={t('documents.start.plannedDate')} optional error={errorOf('plannedDate')}>
              {(control) => (
                <Input
                  type="date"
                  value={plannedDate}
                  onChange={(event) => setPlannedDate(event.target.value)}
                  {...control}
                />
              )}
            </Field>
            {commissionSelect(mandateCommissions.data ?? [], true)}
          </>
        )}

        {type === 'RMC' && (
          <>
            {commissionSelect(officerCommissions, false)}
            <Field label={t('documents.start.month')} error={errorOf('periodMonth')}>
              {(control) => (
                <Input
                  type="month"
                  value={month}
                  max={currentMonth()}
                  onChange={(event) => setMonth(event.target.value)}
                  {...control}
                />
              )}
            </Field>
          </>
        )}

        {type === 'RPJ' &&
          (noProject ? (
            <Alert tone="warning">{t('documents.start.noProject')}</Alert>
          ) : (
            <>
              <Field label={t('documents.start.project')} error={errorOf('projectId')}>
                {(control) => (
                  <Select
                    value={chosenProject}
                    onChange={(event) => setProjectId(event.target.value)}
                    {...control}
                  >
                    {projectList.map((project) => (
                      <option key={project.id} value={project.id}>
                        {project.title}
                      </option>
                    ))}
                  </Select>
                )}
              </Field>
              <Field label={t('documents.start.period')} optional error={errorOf('periodLabel')}>
                {(control) => (
                  <Input
                    value={periodLabel}
                    onChange={(event) => setPeriodLabel(event.target.value)}
                    maxLength={100}
                    placeholder={t('documents.start.periodPlaceholder')}
                    {...control}
                  />
                )}
              </Field>
            </>
          ))}

        {generalError && <Alert tone="danger">{generalError}</Alert>}

        <Button
          type="submit"
          loading={create.isPending}
          disabled={disabled || incomplete || noProject}
        >
          {t('documents.start.submit')}
          <ArrowRight className="size-4" aria-hidden />
        </Button>
      </form>
    </Card>
  );
}
