import { Check, Circle } from 'lucide-react';
import { t } from '@/locales';
import { cn } from '@/shared/lib/cn';
import { PASSWORD_RULES, type PasswordRule } from '../schemas';

const RULES = Object.keys(PASSWORD_RULES) as PasswordRule[];

interface PasswordRulesProps {
  /** Saisie en cours : chaque règle respectée est cochée. */
  password: string;
  email?: string;
}

/** Règles du mot de passe, affichées sous les champs et cochées pendant la saisie. */
export function PasswordRules({ password, email = '' }: PasswordRulesProps) {
  return (
    <div className="rounded-xl border border-border bg-surface-raised px-4 py-3 text-sm">
      <p className="font-semibold">{t('auth.passwordRules.title')}</p>
      <ul className="mt-2 space-y-1 text-muted">
        {RULES.map((rule) => {
          const respected = password !== '' && PASSWORD_RULES[rule](password, email);
          const Icon = respected ? Check : Circle;
          return (
            <li key={rule} className="flex items-center gap-2">
              <Icon className={cn('size-3.5', respected && 'text-primary-text')} aria-hidden />
              {t(`auth.passwordRules.${rule}`)}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
