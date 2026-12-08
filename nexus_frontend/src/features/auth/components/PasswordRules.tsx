import { Check } from 'lucide-react';
import { t, type LocaleKey } from '@/locales';

const RULES: LocaleKey[] = [
  'auth.passwordRules.length',
  'auth.passwordRules.letters',
  'auth.passwordRules.different',
];

/** Règles du mot de passe, affichées sous les champs (le contrôle viendra avec la logique). */
export function PasswordRules() {
  return (
    <div className="rounded-xl border border-border bg-surface-raised px-4 py-3 text-sm">
      <p className="font-semibold">{t('auth.passwordRules.title')}</p>
      <ul className="mt-2 space-y-1 text-muted">
        {RULES.map((rule) => (
          <li key={rule} className="flex items-center gap-2">
            <Check className="size-3.5 text-primary-text" aria-hidden />
            {t(rule)}
          </li>
        ))}
      </ul>
    </div>
  );
}
