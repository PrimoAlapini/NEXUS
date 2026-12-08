import type { Commission } from './models';

/**
 * Les 9 commissions, fixes (note « Update pour la maquette » §2).
 * Elles ne se créent pas : chaque année, le SG les attribue à des officiers (Affectations).
 */
export const COMMISSIONS = [
  { id: 1, name: 'Affaires et Entrepreneuriat' },
  { id: 2, name: 'Communication et Marketing' },
  { id: 3, name: 'Croissance et Développement' },
  { id: 4, name: 'Finances' },
  { id: 5, name: 'Formation' },
  { id: 6, name: 'Management' },
  { id: 7, name: 'Projets et Thème Principal' },
  { id: 8, name: 'Relations Extérieures' },
  { id: 9, name: 'Secrétariat' },
] as const satisfies readonly Commission[];
