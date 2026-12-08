import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import type { LocaleKey } from '@/locales';
import type { User } from '@/shared/domain';
import type { NavSection } from '../navigation';

/** Ce qui change entre l'espace organisation et l'espace Super Admin. */
export interface ShellConfig {
  /** Accueil de l'espace (clic sur le logo). */
  homePath: string;
  profilePath: string;
  sections: NavSection[];
  /** Carte sous le logo : organisation, ou « Administration » pour le Super Admin. */
  context: { name: string; hint: string; icon: ReactNode };
  /** Gros bouton vert du menu (« Nouveau document », « Nouvelle organisation »). */
  primaryAction: { to: string; labelKey: LocaleKey; icon: LucideIcon };
  user: User;
}
