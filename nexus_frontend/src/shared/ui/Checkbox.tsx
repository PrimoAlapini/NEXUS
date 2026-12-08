import type { InputHTMLAttributes, ReactNode } from 'react';
import { cn } from '@/shared/lib/cn';

interface CheckboxProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> {
  label: ReactNode;
  /** Précision sous le libellé. */
  hint?: ReactNode;
}

/** Case à cocher avec son libellé cliquable (rôles, champ obligatoire…). */
export function Checkbox({ label, hint, className, ...props }: CheckboxProps) {
  return (
    <label className={cn('flex items-start gap-3 text-sm', className)}>
      <input
        type="checkbox"
        className="mt-0.5 size-4 shrink-0 accent-[var(--nx-primary)]"
        {...props}
      />
      <span>
        {label}
        {hint && <span className="block text-xs text-muted">{hint}</span>}
      </span>
    </label>
  );
}
