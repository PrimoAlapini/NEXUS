import { ArrowRight, ChevronDown } from 'lucide-react';
import { Link } from 'react-router-dom';
import { t } from '@/locales';
import { verificationPath } from '@/shared/config/routes';
import { formatDate } from '@/shared/lib/format';
import type { SignatureInfo } from '../types';

/** Reçu de la version signée, repliable (maquettes 16 et 21). */
export function SignatureReceipt({ signature }: { signature: SignatureInfo }) {
  const rows = [
    { label: t('documents.receipt.signatory'), value: signature.signerName },
    { label: t('documents.receipt.role'), value: signature.signerRole },
    { label: t('documents.receipt.reference'), value: signature.reference },
    {
      label: t('documents.receipt.code'),
      value: (
        <Link
          to={verificationPath(signature.verificationCode)}
          className="inline-flex items-center gap-1.5 font-mono font-semibold text-primary-text hover:underline"
        >
          {signature.verificationCode}
          <ArrowRight className="size-4" aria-hidden />
        </Link>
      ),
    },
    { label: t('documents.receipt.signedAt'), value: formatDate(signature.signedAt) },
    {
      label: t('documents.receipt.fingerprint'),
      value: <span className="font-mono text-xs break-all">{signature.sha256}</span>,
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
            <dd className="min-w-0 font-semibold">{row.value}</dd>
          </div>
        ))}
      </dl>
    </details>
  );
}
