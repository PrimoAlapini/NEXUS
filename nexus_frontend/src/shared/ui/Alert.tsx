import { AlertTriangle, CheckCircle2, Info, XCircle, type LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { cn } from '@/shared/lib/cn';

export type AlertTone = 'info' | 'success' | 'warning' | 'danger';

const tones: Record<AlertTone, { classes: string; icon: LucideIcon }> = {
  info: { classes: 'border-border bg-surface-raised text-foreground', icon: Info },
  success: { classes: 'border-success/40 bg-success/10 text-success', icon: CheckCircle2 },
  warning: { classes: 'border-warning/40 bg-warning/10 text-warning', icon: AlertTriangle },
  danger: { classes: 'border-danger/40 bg-danger/10 text-danger', icon: XCircle },
};

interface AlertProps {
  tone?: AlertTone;
  title?: ReactNode;
  children?: ReactNode;
  className?: string;
}

/** Message encadré : information, succès, avertissement ou erreur. */
export function Alert({ tone = 'info', title, children, className }: AlertProps) {
  const { classes, icon: Icon } = tones[tone];

  return (
    <div
      role={tone === 'danger' ? 'alert' : 'status'}
      className={cn('flex gap-3 rounded-xl border px-4 py-3 text-sm', classes, className)}
    >
      <Icon className="mt-0.5 size-4 shrink-0" aria-hidden />
      <div className="space-y-0.5">
        {title && <p className="font-semibold">{title}</p>}
        {children && <div className={cn(title && 'opacity-90')}>{children}</div>}
      </div>
    </div>
  );
}
