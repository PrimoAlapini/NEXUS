import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { cn } from '@/shared/lib/cn';
import { Card } from '@/shared/ui/Card';

interface AuthCardProps {
  icon: LucideIcon;
  /** Teinte de l'icône : verte par défaut, orange/rouge pour un état à problème. */
  tone?: 'primary' | 'warning' | 'danger';
  eyebrow?: string;
  title: string;
  description?: ReactNode;
  children?: ReactNode;
}

const iconTones = {
  primary: 'bg-primary-soft text-primary',
  warning: 'bg-warning/10 text-warning',
  danger: 'bg-danger/10 text-danger',
};

/** Carte des écrans d'entrée (maquette 01 et 32) : icône, petit titre vert, grand titre, texte. */
export function AuthCard({
  icon: Icon,
  tone = 'primary',
  eyebrow,
  title,
  description,
  children,
}: AuthCardProps) {
  return (
    <Card className="space-y-6 shadow-2xl shadow-black/10 md:p-8">
      <div className="space-y-4">
        <span className={cn('grid size-11 place-items-center rounded-xl', iconTones[tone])}>
          <Icon className="size-5" aria-hidden />
        </span>
        <div className="space-y-2">
          {eyebrow && (
            <p className="text-xs font-bold tracking-[0.2em] text-primary-text uppercase">
              {eyebrow}
            </p>
          )}
          <h1 className="text-4xl font-semibold">{title}</h1>
          {description && <p className="text-muted">{description}</p>}
        </div>
      </div>
      {children}
    </Card>
  );
}
