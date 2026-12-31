import {
  Archive,
  Building2,
  FileCode2,
  FileText,
  Home,
  Inbox,
  Network,
  SlidersHorizontal,
  Users,
  type LucideIcon,
} from 'lucide-react';
import type { LocaleKey } from '@/locales';
import type { Role } from '@/shared/domain';
import { ROUTES } from '@/shared/config/routes';

export interface NavItem {
  to: string;
  labelKey: LocaleKey;
  icon: LucideIcon;
  /** Rôles qui voient l'entrée. Absent : tout le monde. */
  roles?: Role[];
  /** Actif seulement sur l'adresse exacte (ex. l'accueil). */
  end?: boolean;
}

export interface NavSection {
  titleKey: LocaleKey;
  items: NavItem[];
}

/** Menu de l'espace organisation (maquette 03 et 04). */
export const ORG_NAVIGATION: NavSection[] = [
  {
    titleKey: 'nav.sections.workspace',
    items: [
      { to: ROUTES.app, labelKey: 'nav.home', icon: Home, end: true },
      { to: ROUTES.documents, labelKey: 'nav.documents', icon: FileText },
      { to: ROUTES.archives, labelKey: 'nav.archives', icon: Archive },
      { to: ROUTES.members, labelKey: 'nav.members', icon: Users },
    ],
  },
  {
    titleKey: 'nav.sections.supervision',
    items: [
      { to: ROUTES.toValidate, labelKey: 'nav.toValidate', icon: Inbox, roles: ['org_admin'] },
      { to: ROUTES.assignments, labelKey: 'nav.assignments', icon: Network, roles: ['org_admin'] },
      {
        to: ROUTES.configuration,
        labelKey: 'nav.configuration',
        icon: SlidersHorizontal,
        roles: ['org_admin'],
      },
    ],
  },
];

/** Menu de l'espace Super Admin. */
export const ADMIN_NAVIGATION: NavSection[] = [
  {
    titleKey: 'nav.sections.platform',
    items: [
      { to: ROUTES.adminOrganisations, labelKey: 'nav.organisations', icon: Building2 },
      { to: ROUTES.adminModels, labelKey: 'nav.models', icon: FileCode2 },
    ],
  },
];

/** Garde les entrées autorisées pour ces rôles, et retire les sections devenues vides. */
export function visibleSections(sections: NavSection[], roles: readonly Role[]): NavSection[] {
  return sections
    .map((section) => ({
      ...section,
      items: section.items.filter(
        (item) => !item.roles || item.roles.some((role) => roles.includes(role)),
      ),
    }))
    .filter((section) => section.items.length > 0);
}
