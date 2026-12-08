import { FileText, Upload } from 'lucide-react';
import { useState } from 'react';
import { t } from '@/locales';
import { Badge } from '@/shared/ui/Badge';
import { Button } from '@/shared/ui/Button';
import { DEMO_TEMPLATES, type Template } from '../demo';
import { TemplateVersionDialog } from './TemplateVersionDialog';

/** Modèles Word de l'organisation (maquette 36), un par type de document. */
export function TemplatesTab({ organisationName }: { organisationName: string }) {
  const [editing, setEditing] = useState<Template | null>(null);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <h2 className="text-2xl font-semibold">{t('configuration.templates.heading')}</h2>
          <p className="text-sm text-muted">{t('configuration.templates.description')}</p>
        </div>
        <Badge>{t('configuration.templates.count', { count: DEMO_TEMPLATES.length })}</Badge>
      </div>

      <ul className="divide-y divide-border rounded-2xl border border-border bg-surface px-4">
        {DEMO_TEMPLATES.map((template) => (
          <li
            key={template.type}
            className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between"
          >
            <div className="flex min-w-0 items-start gap-3">
              <span className="grid size-10 shrink-0 place-items-center rounded-lg border border-primary/30 bg-primary-soft text-primary-text">
                <FileText className="size-5" aria-hidden />
              </span>
              <div className="min-w-0 space-y-1">
                <p className="font-semibold">
                  {template.title} · {organisationName}
                </p>
                <p className="truncate text-sm text-muted">{template.file}</p>
                <Badge>{t('configuration.templates.active', { version: template.version })}</Badge>
              </div>
            </div>
            <Button variant="secondary" onClick={() => setEditing(template)}>
              <Upload className="size-4" aria-hidden />
              {t('configuration.templates.newVersion')}
            </Button>
          </li>
        ))}
      </ul>

      <TemplateVersionDialog
        template={editing}
        organisationName={organisationName}
        onClose={() => setEditing(null)}
      />
    </div>
  );
}
