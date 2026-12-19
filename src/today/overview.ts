// Calcoli e regole della pagina Oggi (redesign 2b-4): filtri degli avvisi, riepilogo, prossimi eventi e scadenze.
import type {
  CriticalDeadlineItem,
  EventBooking,
  NotificationCategory,
  NotificationItem,
  NotificationResolutionRecord,
  PreEventBriefing,
} from '../types';
import { todayIso } from '../utils/dates';
import { parseAnyDate } from '../utils/notifications';

/** URGENT / TO_CHECK: per livello, come gli specchietti in alto (pacchetto E-1). */
export type AlertFilter = 'ALL' | 'URGENT' | 'TO_CHECK' | NotificationCategory | 'RESOLVED_ARCHIVE';

/** Ordine fisso dei filtri (scelta 2 del piano 2b-4). */
export const CATEGORY_ORDER: readonly NotificationCategory[] = [
  'duplicati',
  'pre_evento',
  'email_non_inviate',
  'tessere',
  'pagamenti',
  'governance_scadenze',
  'bandi_scadenze',
  'scadenze_manuali',
  'staff_soglie',
  'moduli',
];

/** "Scadenze manuali" comprende anche gli avvisi delle scadenze inserite a mano, come prima. */
export function matchesFilter(n: NotificationItem, filter: AlertFilter): boolean {
  if (filter === 'ALL') return true;
  if (filter === 'RESOLVED_ARCHIVE') return false;
  if (filter === 'URGENT') return n.type === 'urgent';
  if (filter === 'TO_CHECK') return n.type !== 'urgent';
  if (filter === 'scadenze_manuali') return Boolean(n.isCustomDeadline) || n.category === 'scadenze_manuali';
  return n.category === filter;
}

export function countByFilter(
  list: NotificationItem[],
): Record<'ALL' | 'URGENT' | 'TO_CHECK' | NotificationCategory, number> {
  const counts = {
    ALL: list.length,
    URGENT: list.filter((n) => matchesFilter(n, 'URGENT')).length,
    TO_CHECK: list.filter((n) => matchesFilter(n, 'TO_CHECK')).length,
  } as Record<'ALL' | 'URGENT' | 'TO_CHECK' | NotificationCategory, number>;
  for (const category of CATEGORY_ORDER) {
    counts[category] = list.filter((n) => matchesFilter(n, category)).length;
  }
  return counts;
}

/** Solo le categorie con almeno un avviso, più quella scelta, nell'ordine fisso. */
export function visibleCategories(
  counts: Record<'ALL' | NotificationCategory, number>,
  selected: AlertFilter,
): NotificationCategory[] {
  return CATEGORY_ORDER.filter((category) => counts[category] > 0 || category === selected);
}

export function todaySummary(
  list: NotificationItem[],
  bookings: EventBooking[],
): { urgent: number; toCheck: number; unpaidAmount: number; unpaidBookings: number } {
  // Stessa regola di prima per i saldi da incassare.
  const unpaid = bookings.filter((b) => b.confirmed && !b.isBalancePaid && b.balanceAmount > 0);
  return {
    urgent: list.filter((n) => n.type === 'urgent').length,
    toCheck: list.filter((n) => n.type !== 'urgent').length,
    unpaidAmount: Math.round(unpaid.reduce((sum, b) => sum + b.balanceAmount, 0) * 100) / 100,
    unpaidBookings: unpaid.length,
  };
}

/** Eventi da oggi in poi. `generatePreEventBriefings` dà 0 giorni agli eventi senza data: qui si scartano. */
export function upcomingEvents(briefings: PreEventBriefing[], limit = 3): PreEventBriefing[] {
  return briefings
    .filter((b) => b.daysUntilEvent >= 0 && parseAnyDate(b.event.date) !== null)
    .sort((a, b) => a.daysUntilEvent - b.daysUntilEvent)
    .slice(0, limit);
}

export function nearestDeadlines(deadlines: CriticalDeadlineItem[], limit = 4): CriticalDeadlineItem[] {
  return deadlines
    .filter((d) => !d.isCompleted)
    .sort((a, b) => a.daysRemaining - b.daysRemaining)
    .slice(0, limit);
}

export function resolvedRecord(id: string, title: string, note: string, today: string): NotificationResolutionRecord {
  return { itemId: id, status: 'resolved', note: note.trim() || 'Risolto', updatedAt: today, originalTitle: title };
}

export function postponedRecord(
  id: string,
  title: string,
  untilIso: string,
  note: string,
  today: string,
): NotificationResolutionRecord {
  return {
    itemId: id,
    status: 'postponed',
    note: note.trim() || `Rimandata al ${untilIso}`,
    postponedUntilDate: untilIso,
    updatedAt: today,
    originalTitle: title,
  };
}

/** Nuova mappa con il record di `id` messo (o tolto, con `undefined`); la mappa di partenza non cambia. */
export function withRecord(
  map: Record<string, NotificationResolutionRecord> | undefined,
  id: string,
  record: NotificationResolutionRecord | undefined,
): Record<string, NotificationResolutionRecord> {
  const next = { ...(map || {}) };
  if (record) next[id] = record;
  else delete next[id];
  return next;
}

export function addDaysIso(days: number, from: Date): string {
  const d = new Date(from.getFullYear(), from.getMonth(), from.getDate() + days);
  return todayIso(d);
}
