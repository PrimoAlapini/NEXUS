import type { ReactNode } from 'react';
import { cn } from '@/shared/lib/cn';

interface PageHeaderProps {
  title: ReactNode;
  description?: ReactNode;
  /** Petit texte au-dessus du titre (ex. lien retour, code). */
  eyebrow?: ReactNode;
  /** Boutons à droite (sous le titre sur téléphone). */
  actions?: ReactNode;
  className?: string;
}

/** En-tête d'une page de l'espace connecté : grand titre, phrase d'aide, actions (maquette 05). */
export function PageHeader({ title, description, eyebrow, actions, className }: PageHeaderProps) {
  return (
    <header
      className={cn('flex flex-col gap-4 md:flex-row md:items-end md:justify-between', className)}
    >
      <div className="min-w-0 space-y-2">
        {eyebrow && <div className="text-sm text-muted">{eyebrow}</div>}
        <h1 className="text-4xl font-semibold tracking-tight md:text-5xl">{title}</h1>
        {description && <p className="text-muted">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </header>
  );
}
