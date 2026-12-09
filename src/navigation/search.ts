/**
 * Ricerca delle funzioni (spec §7.3): trova pagine e azioni dell'elenco centrale per titolo
 * e parole chiave, ignorando maiuscole e accenti. Non cerca dati. Nessuna espressione
 * regolare costruita dalla ricerca: solo confronti di testo.
 */
import { t } from '../i18n';
import { SECTIONS, type AppIntent, type Section, type SectionId } from './sections';

export interface SearchResult {
  kind: 'section' | 'action';
  sectionId: SectionId;
  actionId?: string;
  intent?: AppIntent;
  title: string;
  sectionTitle: string;
}

export const MAX_SEARCH_RESULTS = 8;

export function normalizeForSearch(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

interface Candidate {
  result: SearchResult;
  title: string;
  /** Titolo, parole chiave e (per le azioni) titolo della pagina, già normalizzati. */
  haystack: string[];
  order: number;
}

function candidatesOf(sections: readonly Section[]): Candidate[] {
  const list: Candidate[] = [];
  sections.forEach((section) => {
    const sectionTitle = t(section.titleKey);
    list.push({
      result: { kind: 'section', sectionId: section.id, title: sectionTitle, sectionTitle },
      title: normalizeForSearch(sectionTitle),
      haystack: [sectionTitle, ...section.keywords].map(normalizeForSearch),
      order: list.length,
    });
    for (const action of section.actions) {
      const title = t(action.titleKey);
      list.push({
        result: {
          kind: 'action',
          sectionId: section.id,
          actionId: action.id,
          intent: action.intent,
          title,
          sectionTitle,
        },
        title: normalizeForSearch(title),
        haystack: [title, ...action.keywords, sectionTitle].map(normalizeForSearch),
        order: list.length,
      });
    }
  });
  return list;
}

/** Pagine e azioni che contengono tutte le parole cercate, le più pertinenti per prime. */
export function searchFunctions(query: string, sections: readonly Section[] = SECTIONS): SearchResult[] {
  const q = normalizeForSearch(query);
  if (!q) return [];
  const words = q.split(' ');

  const rank = (c: Candidate): number => {
    if (c.title.startsWith(q)) return 0;
    if (c.title.includes(q)) return 1;
    return 2;
  };

  return candidatesOf(sections)
    .filter((c) => words.every((w) => c.haystack.some((h) => h.includes(w))))
    .map((c) => ({ c, rank: rank(c), kind: c.result.kind === 'section' ? 0 : 1 }))
    .sort((a, b) => a.rank - b.rank || a.kind - b.kind || a.c.order - b.c.order)
    .slice(0, MAX_SEARCH_RESULTS)
    .map(({ c }) => c.result);
}
