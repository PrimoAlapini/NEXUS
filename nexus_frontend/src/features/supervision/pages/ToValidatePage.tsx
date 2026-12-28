import { Inbox } from 'lucide-react';
import { DocumentTable } from '@/features/documents';
import { t } from '@/locales';
import { reviewPath } from '@/shared/config/routes';
import { formatDate } from '@/shared/lib/format';
import { useCurrentUser } from '@/shared/session';
import { Badge } from '@/shared/ui/Badge';
import { EmptyState } from '@/shared/ui/EmptyState';
import { Eyebrow } from '@/shared/ui/Eyebrow';
import { PageHeader } from '@/shared/ui/PageHeader';
import { QueryState } from '@/shared/ui/QueryState';
import { SecretariatOnly } from '@/shared/ui/SecretariatOnly';
import { useSubmissions } from '../api';

/** File « À valider » du SG (maquette 18). */
export function ToValidatePage() {
  return (
    <SecretariatOnly>
      <ToValidateQueue />
    </SecretariatOnly>
  );
}

function ToValidateQueue() {
  const mandate = useCurrentUser().mandate;
  const submissions = useSubmissions();

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={<Eyebrow>{t('supervision.eyebrow')}</Eyebrow>}
        title={t('pages.toValidate')}
        description={t('supervision.queue.description')}
        actions={
          mandate && (
            <Badge>
              <Inbox className="size-3.5" aria-hidden />
              {mandate.name}
            </Badge>
          )
        }
      />

      <QueryState query={submissions}>
        {(list) =>
          list.length === 0 ? (
            <EmptyState
              icon={Inbox}
              title={t('supervision.queue.emptyTitle')}
              description={t('supervision.queue.emptyDescription')}
            />
          ) : (
            <DocumentTable
              documents={list.map((row) => ({ ...row, updatedAt: row.signedAt }))}
              linkTo={(row) => reviewPath(row.id)}
              detail={(row) =>
                t('supervision.queue.signedBy', {
                  name: row.author.name,
                  date: formatDate(row.signedAt),
                })
              }
            />
          )
        }
      </QueryState>
    </div>
  );
}
