import { z } from 'zod';
import { t } from '@/locales';

/* Champs communs aux formulaires. L'API revérifie tout (app/views/base.py). */

export const required = () => z.string().min(1, t('auth.validation.required'));

export const name = (maxLength = 100) =>
  z
    .string()
    .trim()
    .min(1, t('auth.validation.required'))
    .max(maxLength, t('auth.validation.tooLong'));

export const email = () =>
  z
    .string()
    .trim()
    .min(1, t('auth.validation.required'))
    .regex(/^[^\s@]+@[^\s@]+\.[^\s@]+$/, t('auth.validation.email'));
