import { Building2, Check, ImageUp, Upload } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { t } from '@/locales';
import { Alert } from '@/shared/ui/Alert';
import { Button } from '@/shared/ui/Button';
import { Field } from '@/shared/ui/Field';
import { Input } from '@/shared/ui/Input';
import { DEMO_IDENTITY } from '../demo';
import { FILE_INPUT_CLASSES } from '../fileInput';
import { SectionCard } from './SectionCard';

/**
 * Identité de l'organisation (maquette 34). Pas de couleur d'accent : un seul thème pour
 * toutes les organisations dans cette phase (voir AGENT.md).
 */
export function IdentityTab() {
  const [saved, setSaved] = useState(false);

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setSaved(true);
  }

  const text = (name: keyof typeof DEMO_IDENTITY, label: string, hint?: string) => (
    <Field label={label} hint={hint}>
      {(control) => <Input defaultValue={DEMO_IDENTITY[name]} {...control} />}
    </Field>
  );

  return (
    <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
      <SectionCard icon={Building2} title={t('configuration.identity.title')}>
        <form onSubmit={handleSubmit} className="space-y-5">
          {saved && <Alert tone="success">{t('configuration.saved')}</Alert>}
          <div className="grid gap-4 sm:grid-cols-2">
            {text('name', t('configuration.identity.name'))}
            {text('code', t('configuration.identity.code'), t('configuration.identity.codeHint'))}
            {text('currency', t('configuration.identity.currency'))}
          </div>
          <div className="space-y-4">
            <h3 className="font-semibold">{t('configuration.identity.vocabulary')}</h3>
            <div className="grid gap-4 sm:grid-cols-2">
              {text('commissionLabel', t('configuration.identity.commissionLabel'))}
              {text('commissionHeadLabel', t('configuration.identity.commissionHeadLabel'))}
              {text('validatorLabel', t('configuration.identity.validatorLabel'))}
            </div>
          </div>
          <div className="flex justify-end">
            <Button type="submit">
              <Check className="size-4" aria-hidden />
              {t('configuration.save')}
            </Button>
          </div>
        </form>
      </SectionCard>

      <SectionCard
        icon={ImageUp}
        title={t('configuration.identity.logo')}
        description={t('configuration.identity.logoHint')}
      >
        <Field label={t('configuration.identity.logoFile')}>
          {(control) => (
            <Input
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className={FILE_INPUT_CLASSES}
              {...control}
            />
          )}
        </Field>
        <Button variant="secondary">
          <Upload className="size-4" aria-hidden />
          {t('configuration.save')}
        </Button>
      </SectionCard>
    </div>
  );
}
