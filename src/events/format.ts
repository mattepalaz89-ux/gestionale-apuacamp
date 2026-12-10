import { formatDate } from '../i18n';
import type { AssociationProfile } from '../types';

/** Data dell'evento per esteso ('2027-05-15' → '15 maggio 2027'); un testo che non è una data resta com'è. */
export function formatEventDate(raw: string): string {
  return formatDate(raw, 'long') || raw;
}

/** Etichetta della categoria: quella dell'associazione se c'è, altrimenti l'id con gli spazi. */
export function eventCategoryLabel(category: string, profile: AssociationProfile): string {
  const custom = profile.eventCategories?.find((c) => c.id === category);
  return custom?.label || category.replace(/_/g, ' ');
}
