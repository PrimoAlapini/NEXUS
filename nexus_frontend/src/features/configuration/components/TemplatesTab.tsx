import { FileText, Upload } from 'lucide-react';
import { useCallback, useState } from 'react';
import { t } from '@/locales';
import { Badge } from '@/shared/ui/Badge';
import { Button } from '@/shared/ui/Button';
import { useTemplates } from '../api';
import type { TemplateSlot } from '../types';
import { QueryState } from '@/shared/ui/QueryState';
import { TemplateVersionDialog } from './TemplateVersionDialog';

/** Modèles Word de l'organisation (maquette 36), un par type de document. */
export function TemplatesTab() {
  const [editing, setEditing] = useState<TemplateSlot | null>(null);
  const close = useCallback(() => setEditing(null), []);

  return (
    <QueryState query={useTemplates()}>
      {(slots) => {
        const activeCount = slots.filter((slot) => slot.active).length;
        return (
          <div className="space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="space-y-1">
                <h2 className="text-2xl font-semibold">{t('configuration.templates.heading')}</h2>
                <p className="text-sm text-muted">{t('configuration.templates.description')}</p>
              </div>
              <Badge>{t('configuration.templates.count', { count: activeCount })}</Badge>
            </div>

            <ul className="divide-y divide-border rounded-2xl border border-border bg-surface px-4">
              {slots.map((slot) => (
                <li
                  key={slot.documentType}
                  className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="flex min-w-0 items-start gap-3">
                    <span className="grid size-10 shrink-0 place-items-center rounded-lg border border-primary/30 bg-primary-soft text-primary-text">
                      <FileText className="size-5" aria-hidden />
                    </span>
                    <div className="min-w-0 space-y-1">
                      <p className="text-xs font-bold tracking-[0.2em] text-muted">
                        {slot.documentType} · {t(`documents.types.${slot.documentType}.name`)}
                      </p>
                      {slot.active ? (
                        <>
                          <p className="font-semibold">{slot.active.title}</p>
                          <p className="truncate text-sm text-muted">{slot.active.fileName}</p>
                          <Badge>
                            {t('configuration.templates.active', {
                              version: slot.active.version,
                            })}
                          </Badge>
                        </>
                      ) : (
                        <Badge tone="warning" dot className="whitespace-normal">
                          {t('configuration.templates.missing')}
                        </Badge>
                      )}
                    </div>
                  </div>
                  <Button variant="secondary" onClick={() => setEditing(slot)}>
                    <Upload className="size-4" aria-hidden />
                    {slot.active
                      ? t('configuration.templates.newVersion')
                      : t('configuration.templates.importFirst')}
                  </Button>
                </li>
              ))}
            </ul>

            {editing && <TemplateVersionDialog slot={editing} onClose={close} />}
          </div>
        );
      }}
    </QueryState>
  );
}
