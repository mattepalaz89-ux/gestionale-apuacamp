// Pagina Tessere e rinnovi (redesign 2b-6a, TES-02…04): numeri, filtri e iscritti alle attività,
// con le regole di CardsView prima della tappa e lo stato della tessera di Soci (`cardStatus`).
import type { CashTransaction, EventBooking, EventItem, Member, StaffMember } from '../types';
import { diffDays, parseAnyDate } from '../utils/notifications';
import { sortMembersList } from '../utils/finance';
import { cardStatus } from '../members/renewal';
import type { MemberSort } from '../members/registry';

export type CardsStatusFilter =
  | 'all'
  | 'toRenew'
  | 'active'
  | 'enrolledToRenew'
  | 'expired'
  | 'unpaidOrMissing'
  | 'tessera365';

export const CARDS_STATUS_FILTERS: readonly CardsStatusFilter[] = [
  'all',
  'toRenew',
  'active',
  'enrolledToRenew',
  'expired',
  'unpaidOrMissing',
  'tessera365',
];

export interface CardsFilters {
  search: string;
  /** 'all' oppure l'id della copertura. */
  coverage: string;
  status: CardsStatusFilter;
}

export const NO_CARDS_FILTERS: CardsFilters = { search: '', coverage: 'all', status: 'all' };

/** Iscrizioni confermate del socio: per id, oppure con lo stesso nome (come prima). */
export function enrolledBookings(m: Member, bookings: EventBooking[]): EventBooking[] {
  const name = m.childName.trim().toLowerCase();
  return bookings.filter(
    (b) => b.confirmed && ((b.memberId && b.memberId === m.id) || (b.childName || '').trim().toLowerCase() === name),
  );
}

/** Numero di tessera, quota pagata e non scaduta (anche senza scadenza). */
export function isActiveAndOk(m: Member, ref: Date): boolean {
  const kind = cardStatus(m, ref).kind;
  return kind === 'active' || kind === 'expiring' || kind === 'noExpiry';
}

/** Senza numero, scaduta o da pagare. */
export function needsCard(m: Member, ref: Date): boolean {
  return !isActiveAndOk(m, ref);
}

const isExpired = (m: Member, ref: Date): boolean => {
  const exp = parseAnyDate(m.expiryDate);
  return !!exp && diffDays(exp, ref) < 0;
};

/** Quello che serve per decidere se una tessera è «da saldare» (patch C-1). */
export interface SettleContext {
  bookings: EventBooking[];
  events: EventItem[];
  staff: StaffMember[];
  transactions: CashTransaction[];
}

const lower = (s: string | undefined): string => (s || '').trim().toLowerCase();

/** Ultimo giorno dell'evento (fine, altrimenti inizio); null se la data non si legge. */
function eventLastDay(ev: EventItem): Date | null {
  return parseAnyDate(ev.endDate) || parseAnyDate(ev.date);
}

/** Concluso: segnato così, oppure l'ultimo giorno è già passato (anche se lo stato è rimasto «aperto»). */
export function eventEnded(ev: EventItem, ref: Date): boolean {
  if (ev.status === 'concluso') return true;
  const last = eventLastDay(ev);
  return !!last && diffDays(last, ref) < 0;
}

/** Eventi non annullati a cui il socio partecipa: iscrizione confermata, o compenso da staff per quell'evento. */
export function memberEvents(m: Member, ctx: SettleContext): EventItem[] {
  const bookedIds = new Set(enrolledBookings(m, ctx.bookings).map((b) => b.eventId));
  const name = lower(m.childName);
  const staffIds = new Set(ctx.staff.filter((s) => name && lower(s.name) === name).map((s) => s.id));
  const staffEventIds = new Set(
    ctx.transactions.filter((tx) => tx.staffId && staffIds.has(tx.staffId) && tx.relatedEventId).map((tx) => tx.relatedEventId),
  );
  return ctx.events.filter((ev) => ev.status !== 'annullato' && (bookedIds.has(ev.id) || staffEventIds.has(ev.id)));
}

/**
 * Eventi per cui la tessera è «da saldare»: oggi non è in regola e l'evento non è concluso,
 * oppure è concluso ma durante l'evento la tessera non era valida (va rimediato).
 */
export function settleEvents(m: Member, ctx: SettleContext, ref: Date): EventItem[] {
  if (!needsCard(m, ref)) return [];
  return memberEvents(m, ctx).filter((ev) => {
    if (!eventEnded(ev, ref)) return true;
    const last = eventLastDay(ev);
    return !last || needsCard(m, last);
  });
}

export function cardsToSettle(members: Member[], ctx: SettleContext, ref: Date): Member[] {
  return members.filter((m) => settleEvents(m, ctx, ref).length > 0);
}

export interface CardsStats {
  active: number;
  total: number;
  tessera365: number;
  enrolledToRenew: number;
  inactive: number;
}

export function cardsStats(members: Member[], ctx: SettleContext, ref: Date): CardsStats {
  const stats: CardsStats = { active: 0, total: members.length, tessera365: 0, enrolledToRenew: 0, inactive: 0 };
  for (const m of members) {
    if (m.cardValidityType === 'tessera_365') stats.tessera365++;
    if (isActiveAndOk(m, ref)) stats.active++;
    else if (settleEvents(m, ctx, ref).length > 0) stats.enrolledToRenew++;
    else stats.inactive++;
  }
  return stats;
}

function matchesStatus(m: Member, status: CardsStatusFilter, ctx: SettleContext, ref: Date): boolean {
  switch (status) {
    case 'all':
      return true;
    case 'toRenew':
      return cardStatus(m, ref).kind !== 'active';
    case 'active':
      return isActiveAndOk(m, ref);
    case 'enrolledToRenew':
      return settleEvents(m, ctx, ref).length > 0;
    case 'expired':
      return isExpired(m, ref);
    case 'unpaidOrMissing':
      return cardStatus(m, ref).kind === 'missing' || !m.isPaid;
    case 'tessera365':
      return m.cardValidityType === 'tessera_365';
  }
}

export function filterCards(
  members: Member[],
  ctx: SettleContext,
  filters: CardsFilters,
  sort: MemberSort,
  ref: Date,
): Member[] {
  const q = filters.search.trim().toLowerCase();
  const list = members.filter((m) => {
    if (filters.coverage !== 'all' && m.insuranceType !== filters.coverage) return false;
    if (!matchesStatus(m, filters.status, ctx, ref)) return false;
    if (!q) return true;
    return (
      m.childName.toLowerCase().includes(q) ||
      (m.parentName || '').toLowerCase().includes(q) ||
      (m.membershipCardNumber || '').toLowerCase().includes(q)
    );
  });
  return sortMembersList(list, sort.field, sort.dir);
}
