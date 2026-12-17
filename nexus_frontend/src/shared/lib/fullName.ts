import type { User } from '@/shared/domain';

/** « Camille Renaud ». */
export function fullName(user: Pick<User, 'firstName' | 'lastName'>): string {
  return `${user.firstName} ${user.lastName}`;
}
