import { cn } from '@/shared/lib/cn';

/*
 * Classes partagées entre plusieurs composants (et réutilisables sur un <Link>).
 * Rangées à part : un fichier de composant n'exporte que des composants (rechargement rapide).
 */

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';
export type ButtonSize = 'sm' | 'md' | 'lg';

const buttonVariants: Record<ButtonVariant, string> = {
  primary: 'bg-primary text-primary-foreground shadow-sm hover:brightness-110',
  secondary: 'border border-border bg-surface text-foreground hover:bg-surface-raised',
  ghost: 'text-foreground hover:bg-surface-raised',
  danger: 'border border-danger/40 text-danger hover:bg-danger/10',
};

const buttonSizes: Record<ButtonSize, string> = {
  sm: 'h-9 px-3 text-sm',
  md: 'h-10 px-4 text-sm',
  // 44 px minimum : cible tactile confortable sur téléphone.
  lg: 'h-11 px-5 text-base',
};

/** Apparence d'un bouton. Ex. sur un lien : <Link className={buttonClasses({ variant: 'secondary' })}> */
export function buttonClasses(
  { variant = 'primary', size = 'md' }: { variant?: ButtonVariant; size?: ButtonSize } = {},
  className?: string,
): string {
  return cn(
    'inline-flex items-center justify-center gap-2 rounded-lg font-semibold transition',
    'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring',
    'disabled:pointer-events-none disabled:opacity-50',
    buttonVariants[variant],
    buttonSizes[size],
    className,
  );
}

/** Apparence commune aux champs (Input, Select, et plus tard Textarea). */
export const controlClasses = cn(
  'block w-full rounded-lg border border-border bg-input px-3 text-base text-foreground md:text-sm',
  'placeholder:text-muted/70',
  'focus:border-primary focus:outline-2 focus:outline-offset-0 focus:outline-ring/40',
  'disabled:cursor-not-allowed disabled:opacity-60',
  'aria-invalid:border-danger aria-invalid:focus:outline-danger/40',
);
