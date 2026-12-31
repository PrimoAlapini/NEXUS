import { FileText } from 'lucide-react';
import { Fragment } from 'react';
import { t } from '@/locales';
import { cn } from '@/shared/lib/cn';
import {
  TO_COMPLETE_PATTERN,
  type DocumentSection,
  type SectionTable,
  type SignatureInfo,
} from '../types';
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
 * Les mentions « [à compléter : …] » sont surlignées ; les tableaux suivent le texte de leur rubrique.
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
          <section key={index} className="space-y-2">
            <h3 className="text-xl font-semibold text-paper-heading">{section.title}</h3>
            {section.style === 'list' ? (
              <ul className="list-disc space-y-1 pl-6 font-serif text-[0.95rem] leading-relaxed">
                {section.text
                  .split('\n')
                  .filter((line) => line.trim())
                  .map((line, item) => (
                    <li key={item}>
                      <HighlightedText text={line} />
                    </li>
                  ))}
              </ul>
            ) : (
              section.text && (
                <p className="font-serif text-[0.95rem] leading-relaxed whitespace-pre-line">
                  <HighlightedText text={section.text} />
                </p>
              )
            )}
            {section.tables?.map((table, item) => (
              <PaperTable key={item} table={table} />
            ))}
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

/** Tableau recopié des réponses, bordé comme dans le Word. */
export function PaperTable({ table }: { table: SectionTable }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full border-collapse font-serif text-sm">
        <thead>
          <tr>
            {table.columns.map((column, index) => (
              <th
                key={index}
                scope="col"
                className="border border-paper-border bg-paper-border/40 px-2 py-1.5 text-left font-semibold"
              >
                {column}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {table.rows.map((row, index) => (
            <tr key={index}>
              {row.map((cell, column) => (
                <td
                  key={column}
                  className={cn(
                    'border border-paper-border px-2 py-1.5 align-top',
                    table.numeric[column] && 'text-right tabular-nums',
                  )}
                >
                  {cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
