import { Download, History } from 'lucide-react';
import { t } from '@/locales';
import type { DocumentStatus } from '@/shared/domain';
import { Button } from '@/shared/ui/Button';
import { Card } from '@/shared/ui/Card';
import { DocumentStatusBadge } from '@/shared/ui/DocumentStatusBadge';

export interface VersionEntry {
  version: number;
  detail: string;
  status: DocumentStatus;
  /** Le Word n'existe qu'une fois la version signée. */
  downloadable: boolean;
}

/** Historique des versions d'un document (maquettes 14, 16, 21). */
export function VersionHistory({ versions }: { versions: VersionEntry[] }) {
  return (
    <Card className="space-y-4">
      <div className="flex items-center gap-3">
        <span className="grid size-10 place-items-center rounded-lg border border-primary/30 bg-primary-soft text-primary-text">
          <History className="size-5" aria-hidden />
        </span>
        <h2 className="text-2xl font-semibold">{t('documents.history.title')}</h2>
      </div>
      <ul className="divide-y divide-border">
        {versions.map((entry) => (
          <li
            key={entry.version}
            className="flex flex-col gap-3 py-3 sm:flex-row sm:items-center sm:justify-between"
          >
            <div>
              <p className="font-semibold text-primary-text">
                {t('documents.history.version', { version: entry.version })}
              </p>
              <p className="text-sm text-muted">{entry.detail}</p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <DocumentStatusBadge status={entry.status} />
              {entry.downloadable && (
                <Button variant="secondary" size="sm">
                  <Download className="size-4" aria-hidden />
                  {t('documents.actions.download', { version: entry.version })}
                </Button>
              )}
            </div>
          </li>
        ))}
      </ul>
    </Card>
  );
}
