import { FileText } from 'lucide-react';
import { Fragment } from 'react';
import { t } from '@/locales';
import { cn } from '@/shared/lib/cn';
import { TO_COMPLETE_PATTERN, type DocumentSection, type SignatureInfo } from '../types';
import { SignatureBlock } from './SignatureBlock';

interface DocumentPaperProps {
  organisationName: string;
  title: string;
  sections: DocumentSection[];
  /** Version signée : le bloc de signature (et son tracé) est apposé en fin de document. */
  signature?: { info: SignatureInfo; imageUrl: string };
  className?: string;
}

/**
 * Aperçu du contenu sur une « feuille » blanche (maquettes 14, 16, 21), dans les deux modes.
 * Les mentions « [à compléter : …] » sont surlignées.
 */
export function DocumentPaper({
  organisationName,
  title,
  sections,
  signature,
  className,
}: DocumentPaperProps) {
  return (
    <figure
      className={cn('space-y-2 rounded-2xl border border-border bg-surface p-3 md:p-4', className)}
    >
      <div className="space-y-5 rounded-xl border border-paper-border bg-paper p-6 text-paper-foreground shadow-sm md:p-8">
        <div className="flex items-start justify-between gap-4">
          <p className="text-xs font-bold tracking-[0.15em] text-paper-heading uppercase">
            {organisationName}
          </p>
          <FileText className="size-5 shrink-0 text-paper-heading" aria-hidden />
        </div>
        <h2 className="border-b border-paper-border pb-4 text-3xl font-semibold text-paper-heading md:text-4xl">
          {title}
        </h2>
        {sections.map((section, index) => (
          <section key={index} className="space-y-1.5">
            <h3 className="text-xl font-semibold text-paper-heading">{section.title}</h3>
            <p className="font-serif text-[0.95rem] leading-relaxed whitespace-pre-line">
              <HighlightedText text={section.text} />
            </p>
          </section>
        ))}
        {signature && <SignatureBlock signature={signature.info} imageUrl={signature.imageUrl} />}
      </div>
      <figcaption className="px-1 text-xs text-muted">{t('documents.preview.hint')}</figcaption>
    </figure>
  );
}

/** Texte avec les mentions « à compléter » surlignées. */
export function HighlightedText({ text }: { text: string }) {
  return text.split(TO_COMPLETE_PATTERN).map((part, index) =>
    index % 2 === 1 ? (
      <mark key={index} className="rounded bg-paper-highlight px-1 text-paper-foreground">
        {part}
      </mark>
    ) : (
      <Fragment key={index}>{part}</Fragment>
    ),
  );
}
