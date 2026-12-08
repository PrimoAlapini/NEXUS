import { z } from 'zod';

const schema = z.object({
  VITE_API_URL: z.string().default(''),
  VITE_APP_NAME: z.string().default('NEXUS'),
});

const parsed = schema.safeParse(import.meta.env);

if (!parsed.success) {
  throw new Error(`Variables d'environnement invalides : ${JSON.stringify(parsed.error.issues)}`);
}

export const env = {
  /** Origine de l'API sans slash final. Vide = même origine (proxy Vite en local). */
  apiUrl: parsed.data.VITE_API_URL.replace(/\/$/, ''),
  appName: parsed.data.VITE_APP_NAME,
  mode: import.meta.env.MODE,
  isDev: import.meta.env.DEV,
} as const;
