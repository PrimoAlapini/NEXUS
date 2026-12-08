import { Inbox } from 'lucide-react';
import { DocumentTable } from '@/features/documents';
import { t } from '@/locales';
import { reviewPath } from '@/shared/config/routes';
import { DEMO_MANDATE_YEAR } from '@/shared/demo';
import { useDemoState } from '@/shared/hooks/useDemoState';
import { Badge } from '@/shared/ui/Badge';
import { DemoStateBar } from '@/shared/ui/DemoStateBar';
import { EmptyState } from '@/shared/ui/EmptyState';
import { Eyebrow } from '@/shared/ui/Eyebrow';
import { PageHeader } from '@/shared/ui/PageHeader';
import { SecretariatOnly } from '@/shared/ui/SecretariatOnly';
import { DEMO_SUBMISSIONS } from '../demo';

const STATES = ['withData', 'empty'] as const;

/** File « À valider » du SG (maquette 18). */
export function ToValidatePage() {
  return (
    <SecretariatOnly>
      <ToValidateQueue />
    </SecretariatOnly>
  );
}

function ToValidateQueue() {
  const [state, setState] = useDemoState(STATES, 'withData');
  const submissions = state === 'empty' ? [] : DEMO_SUBMISSIONS;

  return (
    <div className="space-y-6">
      <DemoStateBar
        value={state}
        onChange={setState}
        options={[
          { value: 'withData', label: t('supervision.queue.withData') },
          { value: 'empty', label: t('supervision.queue.empty') },
        ]}
      />

      <PageHeader
        eyebrow={<Eyebrow>{t('supervision.eyebrow')}</Eyebrow>}
        title={t('pages.toValidate')}
        description={t('supervision.queue.description')}
        actions={
          <Badge>
            <Inbox className="size-3.5" aria-hidden />
            {DEMO_MANDATE_YEAR}
          </Badge>
        }
      />

      {submissions.length === 0 ? (
        <EmptyState
          icon={Inbox}
          title={t('supervision.queue.emptyTitle')}
          description={t('supervision.queue.emptyDescription')}
        />
      ) : (
        <DocumentTable documents={submissions} linkTo={(submission) => reviewPath(submission.id)} />
      )}
    </div>
  );
}
