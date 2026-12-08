import { Monitor, Moon, Sun, type LucideIcon } from 'lucide-react';
import { t, type LocaleKey } from '@/locales';
import { cn } from '@/shared/lib/cn';
import { useTheme, type ThemePreference } from '@/shared/theme';

const OPTIONS: { value: ThemePreference; labelKey: LocaleKey; Icon: LucideIcon }[] = [
  { value: 'dark', labelKey: 'theme.dark', Icon: Moon },
  { value: 'light', labelKey: 'theme.light', Icon: Sun },
  { value: 'system', labelKey: 'theme.system', Icon: Monitor },
];

interface ThemeSwitcherProps {
  /** Icônes seules (barre du haut). Par défaut : icône + texte (page profil, écran 05). */
  compact?: boolean;
  className?: string;
}

/** Choix du mode d'affichage : sombre, clair ou celui de l'appareil. */
export function ThemeSwitcher({ compact = false, className }: ThemeSwitcherProps) {
  const { preference, setPreference } = useTheme();

  return (
    <div
      role="radiogroup"
      aria-label={t('theme.label')}
      className={cn('flex flex-wrap gap-2', className)}
    >
      {OPTIONS.map(({ value, labelKey, Icon }) => {
        const selected = preference === value;
        return (
          <button
            key={value}
            type="button"
            role="radio"
            aria-checked={selected}
            aria-label={compact ? t(labelKey) : undefined}
            title={compact ? t(labelKey) : undefined}
            onClick={() => setPreference(value)}
            className={cn(
              'inline-flex h-10 items-center gap-2 rounded-lg border text-sm font-semibold transition',
              'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring',
              compact ? 'w-10 justify-center' : 'px-4',
              selected
                ? 'border-primary bg-primary text-primary-foreground'
                : 'border-border bg-surface text-foreground hover:bg-surface-raised',
            )}
          >
            <Icon className="size-4" aria-hidden />
            {!compact && t(labelKey)}
          </button>
        );
      })}
    </div>
  );
}
