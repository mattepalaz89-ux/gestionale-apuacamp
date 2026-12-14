// Ricerca del socio scrivendo (patch C-1): «Aggiungi iscritto» e, più avanti, le altre finestre.
import type { Member } from '../types';

const fold = (s: string): string => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** Ogni parola scritta è l'inizio di una parola del nome del socio o del genitore; senza accenti né maiuscole. */
export function searchMembers(members: Member[], query: string, limit = 8): Member[] {
  const words = fold(query).split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const found: Member[] = [];
  for (const m of members) {
    const tokens = fold(`${m.childName || ''} ${m.parentName || ''}`).split(/[\s'’-]+/);
    if (words.every((w) => tokens.some((tok) => tok.startsWith(w)))) {
      found.push(m);
      if (found.length >= limit) break;
    }
  }
  return found;
}
