import { Trash2 } from 'lucide-react';
import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { t } from '@/locales';
import { Button } from '@/shared/ui/Button';

/** Encre du tracé : foncée sur fond transparent, lisible sur la feuille comme dans le Word. */
const INK = '#1c2540';

interface SignaturePadProps {
  /** Image PNG du tracé (« data URL »), ou null quand la zone est vide. */
  onChange: (image: string | null) => void;
  disabled?: boolean;
}

/** Zone de tracé de la signature (maquette 15), au doigt, à la souris ou au stylet. */
export function SignaturePad({ onChange, disabled = false }: SignaturePadProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const last = useRef<{ x: number; y: number } | null>(null);
  const [empty, setEmpty] = useState(true);

  // Résolution réelle de l'écran, pour un trait net (écrans haute densité compris).
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ratio = window.devicePixelRatio || 1;
    const { width, height } = canvas.getBoundingClientRect();
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    const context = canvas.getContext('2d');
    if (!context) return;
    context.scale(ratio, ratio);
    context.lineWidth = 2.5;
    context.lineCap = 'round';
    context.lineJoin = 'round';
    context.strokeStyle = INK;
  }, []);

  function point(event: PointerEvent<HTMLCanvasElement>) {
    const rect = event.currentTarget.getBoundingClientRect();
    return { x: event.clientX - rect.left, y: event.clientY - rect.top };
  }

  function start(event: PointerEvent<HTMLCanvasElement>) {
    if (disabled) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    last.current = point(event);
    // Un simple appui laisse un point.
    draw(event);
  }

  function draw(event: PointerEvent<HTMLCanvasElement>) {
    const context = canvasRef.current?.getContext('2d');
    if (!context || !last.current) return;
    const next = point(event);
    context.beginPath();
    context.moveTo(last.current.x, last.current.y);
    context.lineTo(next.x + 0.01, next.y + 0.01);
    context.stroke();
    last.current = next;
    setEmpty(false);
  }

  function end() {
    if (!last.current) return;
    last.current = null;
    onChange(canvasRef.current?.toDataURL('image/png') ?? null);
  }

  function clear() {
    const canvas = canvasRef.current;
    canvas?.getContext('2d')?.clearRect(0, 0, canvas.width, canvas.height);
    setEmpty(true);
    onChange(null);
  }

  return (
    <div className="space-y-2">
      <div className="relative h-40 overflow-hidden rounded-xl border border-dashed border-paper-border bg-paper bg-[repeating-linear-gradient(to_bottom,transparent_0,transparent_2.4rem,var(--nx-paper-border)_2.4rem,var(--nx-paper-border)_calc(2.4rem+1px))]">
        {empty && (
          <span
            aria-hidden
            className="pointer-events-none absolute inset-0 grid place-items-center font-serif text-paper-muted italic"
          >
            {t('signature.padPlaceholder')}
          </span>
        )}
        <canvas
          ref={canvasRef}
          role="img"
          aria-label={t('signature.padLabel')}
          className="absolute inset-0 size-full cursor-crosshair touch-none"
          onPointerDown={start}
          onPointerMove={draw}
          onPointerUp={end}
          onPointerCancel={end}
        />
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-muted">{t('signature.padHint')}</p>
        <Button variant="secondary" size="sm" onClick={clear} disabled={empty || disabled}>
          <Trash2 className="size-4" aria-hidden />
          {t('signature.clear')}
        </Button>
      </div>
    </div>
  );
}
