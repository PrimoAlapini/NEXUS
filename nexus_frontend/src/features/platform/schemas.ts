import { z } from 'zod';
import { t } from '@/locales';
import { email, name, required } from '@/shared/lib/schemas';

/** Mêmes règles que l'API (app/views/platform.py), qui met aussi le code en majuscules. */
export const newOrganisationSchema = z.object({
  name: name(150),
  code: required()
    .trim()
    .regex(/^[A-Za-z0-9]{3,12}$/, t('platform.create.codeInvalid')),
  sgEmail: email(),
});
export type NewOrganisationValues = z.infer<typeof newOrganisationSchema>;
