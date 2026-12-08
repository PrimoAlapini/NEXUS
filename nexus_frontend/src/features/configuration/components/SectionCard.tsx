import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { Card } from '@/shared/ui/Card';

interface SectionCardProps {
  title: string;
  description?: ReactNode;
  icon?: LucideIcon;
  /** Élément à droite du titre (badge, dates…). */
  aside?: ReactNode;
  children: ReactNode;
}

/** Carte d'un onglet de la configuration (maquettes 34 et 35). */
export function SectionCard({ title, description, icon: Icon, aside, children }: SectionCardProps) {
  return (
    <Card className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          {Icon && (
            <span className="grid size-10 shrink-0 place-items-center rounded-lg border border-primary/30 bg-primary-soft text-primary-text">
              <Icon className="size-5" aria-hidden />
            </span>
          )}
          <div>
            <h2 className="text-2xl font-semibold">{title}</h2>
            {description && <p className="text-sm text-muted">{description}</p>}
          </div>
        </div>
        {aside}
      </div>
      {children}
    </Card>
  );
}
