import { t } from '@/locales';
import { env } from '@/shared/config/env';

/** Page technique : confirme que le frontend tourne et affiche sa configuration. */
export function HealthPage() {
  return (
    <section className="space-y-2">
      <h1 className="text-xl font-semibold">{t('health.title')}</h1>
      <p className="text-success">{t('health.ok')}</p>
      <ul className="text-sm text-muted">
        <li>{t('health.environment', { mode: env.mode })}</li>
        <li>{t('health.apiUrl', { url: env.apiUrl || t('health.sameOrigin') })}</li>
      </ul>
    </section>
  );
}
