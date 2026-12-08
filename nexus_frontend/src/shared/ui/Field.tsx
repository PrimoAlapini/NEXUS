import { useId, type ReactNode } from 'react';
import { t } from '@/locales';
import { cn } from '@/shared/lib/cn';

/** Attributs à poser sur le champ pour le relier à son label, son aide et son erreur. */
export interface FieldControlProps {
  id: string;
  'aria-invalid': boolean | undefined;
  'aria-describedby': string | undefined;
}

interface FieldProps {
  label: ReactNode;
  /** Message d'erreur sous le champ (ex. erreur 422 de Laravel). */
  error?: string;
  /** Aide affichée sous le champ quand il n'y a pas d'erreur. */
  hint?: ReactNode;
  /** Ajoute « facultatif » après le label. */
  optional?: boolean;
  className?: string;
  children: (control: FieldControlProps) => ReactNode;
}

/**
 * Label + champ + aide/erreur, accessibles.
 *
 * <Field label="Adresse e-mail" error={errors.email}>
 *   {(control) => <Input type="email" {...control} />}
 * </Field>
 */
export function Field({ label, error, hint, optional, className, children }: FieldProps) {
  const id = useId();
  const messageId = `${id}-message`;
  const message = error ?? hint;

  return (
    <div className={cn('space-y-1.5', className)}>
      <label htmlFor={id} className="block text-sm font-semibold text-foreground">
        {label}
        {optional && <span className="ml-1.5 font-normal text-muted">{t('common.optional')}</span>}
      </label>
      {children({
        id,
        'aria-invalid': error ? true : undefined,
        'aria-describedby': message ? messageId : undefined,
      })}
      {message && (
        <p
          id={messageId}
          role={error ? 'alert' : undefined}
          className={cn('text-sm', error ? 'text-danger' : 'text-muted')}
        >
          {message}
        </p>
      )}
    </div>
  );
}
