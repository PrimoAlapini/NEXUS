import { Search } from 'lucide-react';
import { t } from '@/locales';
import type { DocumentType } from '@/shared/domain';
import { Field } from '@/shared/ui/Field';
import { Input } from '@/shared/ui/Input';
import { Select } from '@/shared/ui/Select';

interface DocumentFiltersProps {
  search: string;
  onSearchChange: (value: string) => void;
  type: DocumentType | '';
  onTypeChange: (value: DocumentType | '') => void;
  /** Types proposés dans la liste déroulante. */
  types: readonly DocumentType[];
}

/** Recherche par titre et filtre par type (maquettes 17 et 23). */
export function DocumentFilters({
  search,
  onSearchChange,
  type,
  onTypeChange,
  types,
}: DocumentFiltersProps) {
  return (
    <div className="grid gap-3 rounded-2xl border border-border bg-surface p-4 sm:grid-cols-[minmax(0,1fr)_16rem]">
      <Field label={t('documents.list.search')}>
        {(control) => (
          <div className="relative">
            <Search
              className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted"
              aria-hidden
            />
            <Input
              type="search"
              value={search}
              onChange={(event) => onSearchChange(event.target.value)}
              placeholder={t('documents.list.searchPlaceholder')}
              className="pl-9"
              {...control}
            />
          </div>
        )}
      </Field>
      <Field label={t('documents.list.type')}>
        {(control) => (
          <Select
            value={type}
            onChange={(event) => onTypeChange(event.target.value as DocumentType | '')}
            {...control}
          >
            <option value="">{t('documents.list.allTypes')}</option>
            {types.map((code) => (
              <option key={code} value={code}>
                {t(`documents.types.${code}.name`)}
              </option>
            ))}
          </Select>
        )}
      </Field>
    </div>
  );
}
