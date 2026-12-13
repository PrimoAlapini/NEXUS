/** Une commission en cours d'édition. `key` sert à React : le nom, lui, peut changer. */
export interface DraftCommission {
  key: string;
  name: string;
}

let lastKey = 0;

export function newCommissionKey(): string {
  lastKey += 1;
  return `commission-${lastKey}`;
}

/** Prépare une liste existante pour l'édition (ou la recopie depuis un autre mandat). */
export function toDrafts(commissions: readonly { name: string }[]): DraftCommission[] {
  return commissions.map((commission) => ({ key: newCommissionKey(), name: commission.name }));
}

function normalize(name: string): string {
  return name.trim().toLocaleLowerCase('fr');
}

/** Le nom est-il déjà pris dans ce mandat ? `exceptKey` : la commission elle-même. */
export function isDuplicateName(
  commissions: readonly DraftCommission[],
  name: string,
  exceptKey?: string,
): boolean {
  const wanted = normalize(name);
  return commissions.some(
    (commission) => commission.key !== exceptKey && normalize(commission.name) === wanted,
  );
}

/** Chaque commission a un nom, différent des autres (unique par mandat, comme en base). */
export function areCommissionsValid(commissions: readonly DraftCommission[]): boolean {
  return commissions.every(
    (commission) =>
      commission.name.trim() !== '' &&
      !isDuplicateName(commissions, commission.name, commission.key),
  );
}
