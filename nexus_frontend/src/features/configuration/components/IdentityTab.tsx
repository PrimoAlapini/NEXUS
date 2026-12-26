import { Building2, Check, ImageUp } from 'lucide-react';
import { t } from '@/locales';
import { Button } from '@/shared/ui/Button';
import { useOrganisationSettings } from '../api';
import { IdentityForm } from './IdentityForm';
import { LogoField } from './LogoField';
import { QueryState } from '@/shared/ui/QueryState';
import { SectionCard } from './SectionCard';

/**
 * Identité de l'organisation (maquette 34). Pas de couleur d'accent : un seul thème pour
 * toutes les organisations dans cette phase (voir AGENT.md).
 */
export function IdentityTab() {
  return (
    <QueryState query={useOrganisationSettings()}>
      {(organisation) => (
        <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
          <SectionCard icon={Building2} title={t('configuration.identity.title')}>
            <IdentityForm
              organisation={organisation}
              showSaved
              actions={(saving) => (
                <div className="flex justify-end">
                  <Button type="submit" loading={saving}>
                    <Check className="size-4" aria-hidden />
                    {t('configuration.save')}
                  </Button>
                </div>
              )}
            />
          </SectionCard>

          <SectionCard icon={ImageUp} title={t('configuration.identity.logo')}>
            <LogoField organisation={organisation} />
          </SectionCard>
        </div>
      )}
    </QueryState>
  );
}
