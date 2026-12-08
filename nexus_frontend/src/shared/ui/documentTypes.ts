import { CalendarDays, ChartColumn, ClipboardList, PenLine, type LucideIcon } from 'lucide-react';
import type { DocumentType } from '@/shared/domain';

/** Icône de chaque type de document (maquette 03 et 06). */
export const DOCUMENT_TYPE_ICONS: Record<DocumentType, LucideIcon> = {
  DPJ: ClipboardList,
  RMC: CalendarDays,
  RPJ: ChartColumn,
  PRO: PenLine,
};
