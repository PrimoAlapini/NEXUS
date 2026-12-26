import { z } from 'zod';
import { t } from '@/locales';
import { name } from '@/shared/lib/schemas';

/* Mêmes règles que l'API (app/views/configuration.py). */

export const identitySchema = z.object({
  name: name(150),
  currency: z
    .string()
    .trim()
    .regex(/^[A-Za-z]{3}$/, t('configuration.identity.currencyInvalid'))
    .transform((value) => value.toUpperCase()),
  commissionLabel: name(60),
  commissionHeadLabel: name(60),
  validatorLabel: name(60),
});
export type IdentityFormValues = z.input<typeof identitySchema>;

export const mandateSchema = z
  .object({
    name: name(50).regex(/[A-Za-z0-9]/, t('configuration.mandates.nameInvalid')),
    startDate: z.string().min(1, t('auth.validation.required')),
    endDate: z.string().min(1, t('auth.validation.required')),
  })
  .refine((values) => !values.startDate || !values.endDate || values.endDate > values.startDate, {
    path: ['endDate'],
    message: t('configuration.mandates.endBeforeStart'),
  });
export type MandateFormValues = z.infer<typeof mandateSchema>;

/** Une ligne par type de réunion ; lignes vides retirées. */
export function meetingTypeLines(text: string): string[] {
  return text
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);
}
