import { t } from '@/locales';
import { formatDate } from '@/shared/lib/format';
import type { SignatureInfo } from '../demo';
import { DrawnSignature } from './DrawnSignature';

/**
 * Bloc de signature apposé en fin de document signé (note « Update pour la maquette » §4) :
 * signataire, fonction, date, référence, code de vérification et signature dessinée.
 * Aucune mention de certification ni de valeur juridique.
 */
export function SignatureBlock({ signature }: { signature: SignatureInfo }) {
  const rows = [
    { label: t('documents.signatureBlock.signatory'), value: signature.signatory },
    { label: t('documents.signatureBlock.role'), value: signature.role },
    { label: t('documents.signatureBlock.signedAt'), value: formatDate(signature.signedAt) },
    { label: t('documents.signatureBlock.reference'), value: signature.reference, mono: true },
    { label: t('documents.signatureBlock.code'), value: signature.code, mono: true },
  ];

  return (
    <section
      aria-label={t('documents.signatureBlock.title')}
      className="mt-8 grid gap-4 border-t border-paper-border pt-5 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]"
    >
      <dl className="space-y-1.5 text-sm">
        {rows.map((row) => (
          <div key={row.label} className="flex flex-wrap gap-x-2">
            <dt className="text-paper-muted">{row.label} :</dt>
            <dd className={row.mono ? 'font-mono font-semibold' : 'font-semibold'}>{row.value}</dd>
          </div>
        ))}
      </dl>
      <figure className="flex flex-col items-start sm:items-end">
        <DrawnSignature className="h-20 max-w-60" />
        <figcaption className="text-xs text-paper-muted">
          {t('documents.signatureBlock.drawn')}
        </figcaption>
      </figure>
    </section>
  );
}
