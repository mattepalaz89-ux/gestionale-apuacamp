import type { AssociationProfile } from '../types';
import { formatIsoToDisplay } from '../utils/dates';

/** Data come la vuole l'associazione: '2027-05-15' → '15/05/2027' (patch C-1); un testo che non è una data resta com'è. */
export function formatEventDate(raw: string): string {
  return formatIsoToDisplay(raw) || raw;
}

/** Etichetta della categoria: quella dell'associazione se c'è, altrimenti l'id con gli spazi. */
export function eventCategoryLabel(category: string, profile: AssociationProfile): string {
  const custom = profile.eventCategories?.find((c) => c.id === category);
  return custom?.label || category.replace(/_/g, ' ');
}
