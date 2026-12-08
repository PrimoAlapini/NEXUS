import { cn } from '@/shared/lib/cn';

/** Étoile à quatre branches de NEXUS. Hérite de la couleur du texte (currentColor). */
export function LogoMark({
  className,
  strokeWidth = 2,
}: {
  className?: string;
  /** Épaisseur du trait (plus fine pour la grande étoile décorative). */
  strokeWidth?: number;
}) {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden className={cn('size-6', className)}>
      <path
        d="M12 2.5c.8 5 4.5 8.7 9.5 9.5-5 .8-8.7 4.5-9.5 9.5-.8-5-4.5-8.7-9.5-9.5 5-.8 8.7-4.5 9.5-9.5Z"
        stroke="currentColor"
        strokeWidth={strokeWidth}
        strokeLinejoin="round"
      />
    </svg>
  );
}

interface LogoProps {
  className?: string;
  /** Masque le mot « NEXUS » (barre étroite, mobile). */
  markOnly?: boolean;
}

/** Logo complet : étoile verte + « NEXUS » espacé, comme dans la maquette. */
export function Logo({ className, markOnly = false }: LogoProps) {
  return (
    <span className={cn('inline-flex items-center gap-2.5', className)}>
      <LogoMark className="text-primary" />
      {markOnly ? (
        <span className="sr-only">NEXUS</span>
      ) : (
        <span className="font-display text-2xl font-semibold tracking-[0.2em] text-foreground">
          NEXUS
        </span>
      )}
    </span>
  );
}
