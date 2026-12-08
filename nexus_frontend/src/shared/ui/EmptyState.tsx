import { Sparkles, type LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { cn } from '@/shared/lib/cn';

interface EmptyStateProps {
  icon?: LucideIcon;
  title: string;
  description?: ReactNode;
  action?: ReactNode;
  className?: string;
}

/** Liste vide : icône, titre centré, explication (maquette 04, « Aucun document »). */
export function EmptyState({
  icon: Icon = Sparkles,
  title,
  description,
  action,
  className,
}: EmptyStateProps) {
  return (
    <div
      className={cn(
        'flex flex-col items-center gap-3 rounded-2xl border border-border bg-surface px-6 py-10 text-center',
        className,
      )}
    >
      <span className="grid size-11 place-items-center rounded-xl border border-border bg-surface-raised text-primary-text">
        <Icon className="size-5" aria-hidden />
      </span>
      <h3 className="text-2xl font-semibold">{title}</h3>
      {description && <p className="max-w-md text-muted">{description}</p>}
      {action && <div className="pt-2">{action}</div>}
    </div>
  );
}
