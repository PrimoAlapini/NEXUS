import type { HTMLAttributes } from 'react';
import { cn } from '@/shared/lib/cn';

/** Bloc de contenu à fond « surface », bordure fine et coins arrondis (maquette). */
export function Card({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn('rounded-2xl border border-border bg-surface p-5 md:p-7', className)}
      {...props}
    />
  );
}
