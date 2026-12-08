import { ArrowRight, ChevronDown } from 'lucide-react';
import { Link } from 'react-router-dom';
import { t } from '@/locales';
import { ROUTES } from '@/shared/config/routes';
import { formatDate } from '@/shared/lib/format';
import { DEMO_RECEIPT } from '../demo';

/** Reçu de la version signée, repliable (maquettes 16 et 21). */
export function SignatureReceipt() {
  const rows = [
    { label: t('documents.receipt.signatory'), value: DEMO_RECEIPT.signatory },
    { label: t('documents.receipt.role'), value: DEMO_RECEIPT.role },
    { label: t('documents.receipt.reference'), value: DEMO_RECEIPT.reference },
    {
      label: t('documents.receipt.code'),
      value: (
        <Link
          to={ROUTES.verification}
          className="inline-flex items-center gap-1.5 font-semibold text-primary-text hover:underline"
        >
          {DEMO_RECEIPT.code}
          <ArrowRight className="size-4" aria-hidden />
        </Link>
      ),
    },
    { label: t('documents.receipt.signedAt'), value: formatDate(DEMO_RECEIPT.signedAt) },
    {
      label: t('documents.receipt.fingerprint'),
      value: <span className="font-mono text-xs break-all">{DEMO_RECEIPT.fingerprint}</span>,
    },
  ];

  return (
    <details open className="group rounded-2xl border border-border bg-surface p-5 md:p-7">
      <summary className="flex cursor-pointer list-none items-center gap-2 font-semibold">
        <ChevronDown className="size-4 -rotate-90 transition group-open:rotate-0" aria-hidden />
        {t('documents.receipt.title')}
      </summary>
      <dl className="mt-4 divide-y divide-border">
        {rows.map((row) => (
          <div key={row.label} className="grid gap-1 py-3 sm:grid-cols-[14rem_minmax(0,1fr)]">
            <dt className="text-sm text-muted">{row.label}</dt>
            <dd className="font-semibold">{row.value}</dd>
          </div>
        ))}
      </dl>
    </details>
  );
}
