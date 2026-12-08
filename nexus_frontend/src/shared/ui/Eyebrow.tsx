import type { ReactNode } from 'react';
import { cn } from '@/shared/lib/cn';

/** Petit titre vert en capitales au-dessus d'un grand titre (« ATELIER DE RÉDACTION », « DPJ »). */
export function Eyebrow({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <p className={cn('text-xs font-bold tracking-[0.2em] text-primary-text uppercase', className)}>
      {children}
    </p>
  );
}
