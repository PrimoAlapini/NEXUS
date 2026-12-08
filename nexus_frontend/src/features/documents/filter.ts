import type { DocumentType } from '@/shared/domain';

/** Filtre d'affichage sur une liste en dur (démo). */
export function filterDocuments<T extends { title: string; type: DocumentType }>(
  documents: T[],
  search: string,
  type: DocumentType | '',
): T[] {
  const query = search.trim().toLowerCase();
  return documents.filter(
    (document) =>
      (!type || document.type === type) && (!query || document.title.toLowerCase().includes(query)),
  );
}
