import { Check } from 'lucide-react';
import { t } from '@/locales';
import { cn } from '@/shared/lib/cn';

interface OnboardingStepperProps {
  steps: { key: string; title: string; description: string }[];
  current: number;
  /** Revenir à une étape déjà passée. */
  onSelect: (index: number) => void;
}

/**
 * Progression de l'onboarding. Téléphone : « Étape 2 sur 5 » et une barre.
 * Écran large : la liste des étapes ; celles déjà passées restent cliquables.
 */
export function OnboardingStepper({ steps, current, onSelect }: OnboardingStepperProps) {
  const currentStep = steps[current];

  return (
    <nav aria-label={t('onboarding.progress')}>
      <div className="space-y-2 md:hidden">
        <p className="text-sm text-muted">
          {t('onboarding.stepOf', { current: current + 1, total: steps.length })}
          {currentStep && <strong className="ml-1.5 text-foreground">{currentStep.title}</strong>}
        </p>
        <div className="h-1.5 overflow-hidden rounded-full bg-surface-raised">
          <div
            className="h-full rounded-full bg-primary transition-all"
            style={{ width: `${((current + 1) / steps.length) * 100}%` }}
          />
        </div>
      </div>

      <ol className="hidden space-y-1 md:block">
        {steps.map((step, index) => {
          const done = index < current;
          const active = index === current;
          return (
            <li key={step.key}>
              <button
                type="button"
                onClick={() => onSelect(index)}
                disabled={!done}
                aria-current={active ? 'step' : undefined}
                className={cn(
                  'flex w-full items-start gap-3 rounded-xl p-3 text-left transition',
                  active && 'bg-surface-raised',
                  done && 'hover:bg-surface-raised',
                  !done && !active && 'opacity-60',
                )}
              >
                <span
                  className={cn(
                    'grid size-7 shrink-0 place-items-center rounded-full border text-xs font-bold',
                    done && 'border-primary bg-primary text-primary-foreground',
                    active && 'border-primary text-primary-text',
                    !done && !active && 'border-border text-muted',
                  )}
                >
                  {done ? <Check className="size-4" aria-hidden /> : index + 1}
                </span>
                <span className="min-w-0">
                  <span className="block text-sm font-semibold">{step.title}</span>
                  <span className="block text-xs text-muted">{step.description}</span>
                </span>
              </button>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
