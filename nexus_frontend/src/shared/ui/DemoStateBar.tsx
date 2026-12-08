import { Eye } from 'lucide-react';
import { t } from '@/locales';
import { cn } from '@/shared/lib/cn';

interface DemoStateBarProps<T extends string> {
  value: T;
  onChange: (next: T) => void;
  options: { value: T; label: string }[];
  className?: string;
}

/**
 * Barre « Aperçu » (temporaire) : bascule entre les états d'une page pour les voir.
 * Se pilote avec useDemoState. Disparaîtra avec la vraie logique.
 */
export function DemoStateBar<T extends string>({
  value,
  onChange,
  options,
  className,
}: DemoStateBarProps<T>) {
  return (
    <div
      role="radiogroup"
      aria-label={t('demo.states')}
      className={cn(
        'flex flex-wrap items-center gap-1.5 rounded-xl border border-dashed border-primary/50 p-1.5 text-xs',
        className,
      )}
    >
      <span className="flex items-center gap-1.5 px-2 font-semibold text-primary-text">
        <Eye className="size-3.5" aria-hidden />
        {t('demo.states')}
      </span>
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={selected}
            onClick={() => onChange(option.value)}
            className={cn(
              'rounded-lg px-2.5 py-1.5 font-semibold transition',
              selected
                ? 'bg-primary text-primary-foreground'
                : 'text-muted hover:bg-surface-raised hover:text-foreground',
            )}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
