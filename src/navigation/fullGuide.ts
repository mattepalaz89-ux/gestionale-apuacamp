// Guida completa (redesign D-8, GUI-02): le guide di tutte le pagine, con ricerca e filtro per pagina.
import { t } from '../i18n';
import { PAGE_GUIDES, type GuideItem } from './guides';
import { normalizeForSearch } from './search';
import { SECTIONS, type SectionId } from './sections';

export interface FullGuideSection {
  id: SectionId;
  items: readonly GuideItem[];
}

/**
 * Pagine nell'ordine del menu. Con una ricerca: la pagina trovata dal titolo mostra tutte le sue righe,
 * altrimenti solo le righe che contengono il testo cercato (senza maiuscole e accenti).
 */
export function fullGuideSections(query: string, only: SectionId | 'all'): FullGuideSection[] {
  const q = normalizeForSearch(query);
  const out: FullGuideSection[] = [];
  for (const section of SECTIONS) {
    if (only !== 'all' && section.id !== only) continue;
    const items = PAGE_GUIDES[section.id];
    if (!q || normalizeForSearch(t(section.titleKey)).includes(q)) {
      out.push({ id: section.id, items });
      continue;
    }
    const matching = items.filter((item) => normalizeForSearch(t(item.textKey)).includes(q));
    if (matching.length > 0) out.push({ id: section.id, items: matching });
  }
  return out;
}
