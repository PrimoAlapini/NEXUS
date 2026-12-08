import { DocumentTypeGrid } from '@/features/documents';
import { t } from '@/locales';
import type { Role } from '@/shared/domain';

/** Actions rapides de l'accueil (maquettes 03 et 04) : les 4 types, verrouillés selon les rôles. */
export function QuickActions({ roles }: { roles: readonly Role[] }) {
  return (
    <section className="space-y-4">
      <div>
        <h2 className="text-3xl font-semibold">{t('home.quickActions')}</h2>
        <p className="text-muted">{t('home.quickActionsHint')}</p>
      </div>
      <DocumentTypeGrid roles={roles} />
    </section>
  );
}
