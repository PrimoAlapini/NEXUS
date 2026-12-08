import { cn } from '@/shared/lib/cn';

/**
 * Signature tracée à l'écran (démo : un tracé d'exemple).
 * Plus tard, l'image capturée au moment de signer, enregistrée avec la version signée uniquement.
 */
export function DrawnSignature({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 440 110" className={cn('h-28 w-full max-w-md', className)} aria-hidden>
      <path
        d="M20 90 C 40 60, 50 40, 80 35 S 130 20, 150 35 C 140 60, 120 75, 110 92 C 150 85, 190 70, 220 60 L 230 50 C 228 70, 225 85, 232 88 C 260 80, 290 66, 320 58 C 330 56, 336 62, 345 75 C 370 66, 400 60, 430 58"
        fill="none"
        strokeWidth="3.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="stroke-paper-heading"
      />
    </svg>
  );
}
