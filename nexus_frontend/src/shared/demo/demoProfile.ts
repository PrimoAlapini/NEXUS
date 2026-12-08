import { useSyncExternalStore } from 'react';
import { ROLES, type Role, type User } from '@/shared/domain';
import { DEMO_USERS } from './data';

/*
 * PROFIL DE DÉMO (temporaire)
 * Remplace la connexion pendant la phase « pages d'abord » : on choisit un profil
 * pour voir les menus et les pages de chaque rôle. Mémorisé dans le navigateur.
 */

const STORAGE_KEY = 'nexus-demo-profile';
const DEFAULT_PROFILE: Role = 'org_admin';

function readStored(): Role {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    return ROLES.includes(stored as Role) ? (stored as Role) : DEFAULT_PROFILE;
  } catch {
    return DEFAULT_PROFILE;
  }
}

let current: Role = readStored();
const listeners = new Set<() => void>();

export function setDemoProfile(profile: Role): void {
  current = profile;
  try {
    localStorage.setItem(STORAGE_KEY, profile);
  } catch {
    // Non mémorisé, mais appliqué pour cette visite.
  }
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Profil de démo affiché et utilisateur correspondant. */
export function useDemoProfile(): { profile: Role; user: User } {
  const profile = useSyncExternalStore(subscribe, () => current);
  return { profile, user: DEMO_USERS[profile] };
}
