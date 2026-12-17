import { z } from 'zod';
import { t } from '@/locales';

const required = () => z.string().min(1, t('auth.validation.required'));

const name = () =>
  z.string().trim().min(1, t('auth.validation.required')).max(100, t('auth.validation.tooLong'));

const email = () =>
  z
    .string()
    .trim()
    .min(1, t('auth.validation.required'))
    .regex(/^[^\s@]+@[^\s@]+\.[^\s@]+$/, t('auth.validation.email'));

/** Règles du mot de passe, les mêmes que côté API (app/models/credentials.py). */
export const PASSWORD_RULES = {
  length: (password: string) => [...password].length >= 10,
  letters: (password: string) => /\p{L}/u.test(password) && /\p{Nd}/u.test(password),
  different: (password: string, accountEmail: string) => {
    const login = accountEmail.split('@')[0]?.toLowerCase() ?? '';
    return login.length < 3 || !password.toLowerCase().includes(login);
  },
};

export type PasswordRule = keyof typeof PASSWORD_RULES;

/** Nouveau mot de passe. `accountEmail` vide : seule l'API vérifie la dernière règle. */
const newPassword = (accountEmail: string) =>
  required()
    .max(128, t('auth.validation.tooLong'))
    .superRefine((password, context) => {
      const failed = (Object.keys(PASSWORD_RULES) as PasswordRule[]).find(
        (rule) => !PASSWORD_RULES[rule](password, accountEmail),
      );
      if (password && failed) {
        context.addIssue({ code: 'custom', message: t(`auth.validation.${failed}`) });
      }
    });

const mismatch = () => ({ path: ['confirmation'], message: t('auth.validation.mismatch') });

export const loginSchema = z.object({ email: email(), password: required() });
export type LoginValues = z.infer<typeof loginSchema>;

export const forgotPasswordSchema = z.object({ email: email() });
export type ForgotPasswordValues = z.infer<typeof forgotPasswordSchema>;

export const activationSchema = (accountEmail: string) =>
  z
    .object({
      firstName: name(),
      lastName: name(),
      password: newPassword(accountEmail),
      confirmation: required(),
    })
    .refine((values) => values.password === values.confirmation, mismatch());
export type ActivationValues = z.infer<ReturnType<typeof activationSchema>>;

export const resetPasswordSchema = z
  .object({ password: newPassword(''), confirmation: required() })
  .refine((values) => values.password === values.confirmation, mismatch());
export type ResetPasswordValues = z.infer<typeof resetPasswordSchema>;

export const changePasswordSchema = (accountEmail: string) =>
  z
    .object({
      currentPassword: required(),
      newPassword: newPassword(accountEmail),
      confirmation: required(),
    })
    .refine((values) => values.newPassword === values.confirmation, mismatch());
export type ChangePasswordValues = z.infer<ReturnType<typeof changePasswordSchema>>;
