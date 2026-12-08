import { Loader2 } from 'lucide-react';
import { t } from '@/locales';
import { cn } from '@/shared/lib/cn';

interface SpinnerProps {
  /** Centre le spinner sur tout l'écran (chargement initial d'une page). */
  fullPage?: boolean;
  className?: string;
}

export function Spinner({ fullPage = false, className }: SpinnerProps) {
  const spinner = (
    <span role="status" aria-label={t('common.loading')} className="inline-flex">
      <Loader2 className={cn('size-5 animate-spin text-muted', className)} aria-hidden />
    </span>
  );

  if (!fullPage) return spinner;
  return <div className="grid min-h-dvh place-items-center">{spinner}</div>;
}
