import { RotateCcw, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { DrawnSignature } from '@/features/documents';
import { t } from '@/locales';
import { Button } from '@/shared/ui/Button';

/**
 * Zone de tracé de la signature (maquette 15).
 * Phase actuelle : un tracé d'exemple, que l'on peut effacer ou remettre. La vraie capture
 * (au doigt, à la souris ou au stylet) viendra avec la logique.
 */
export function SignaturePad() {
  const [drawn, setDrawn] = useState(true);

  return (
    <div className="space-y-2">
      <div
        role="img"
        aria-label={t('signature.padLabel')}
        className="relative grid h-40 place-items-center overflow-hidden rounded-xl border border-dashed border-paper-border bg-paper bg-[repeating-linear-gradient(to_bottom,transparent_0,transparent_2.4rem,var(--nx-paper-border)_2.4rem,var(--nx-paper-border)_calc(2.4rem+1px))]"
      >
        {drawn ? (
          <DrawnSignature />
        ) : (
          <span className="font-serif text-paper-muted italic">
            {t('signature.padPlaceholder')}
          </span>
        )}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-muted">{t('signature.padHint')}</p>
        <div className="flex gap-2">
          <Button
            variant="secondary"
            size="sm"
            onClick={() => setDrawn(true)}
            aria-label={t('common.retry')}
            title={t('common.retry')}
          >
            <RotateCcw className="size-4" aria-hidden />
          </Button>
          <Button variant="secondary" size="sm" onClick={() => setDrawn(false)}>
            <Trash2 className="size-4" aria-hidden />
            {t('signature.clear')}
          </Button>
        </div>
      </div>
    </div>
  );
}
