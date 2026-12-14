// Pagina Tessere e rinnovi (redesign 2b-6a, TES-02…04): numeri, filtri e iscritti alle attività,
// con le regole di CardsView prima della tappa e lo stato della tessera di Soci (`cardStatus`).
import type { EventBooking, Member } from '../types';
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

export interface CardsStats {
  active: number;
  total: number;
  tessera365: number;
  enrolledToRenew: number;
  inactive: number;
}

export function cardsStats(members: Member[], bookings: EventBooking[], ref: Date): CardsStats {
  const stats: CardsStats = { active: 0, total: members.length, tessera365: 0, enrolledToRenew: 0, inactive: 0 };
  for (const m of members) {
    if (m.cardValidityType === 'tessera_365') stats.tessera365++;
    if (isActiveAndOk(m, ref)) stats.active++;
    else if (enrolledBookings(m, bookings).length > 0) stats.enrolledToRenew++;
    else stats.inactive++;
  }
  return stats;
}

function matchesStatus(m: Member, status: CardsStatusFilter, bookings: EventBooking[], ref: Date): boolean {
  switch (status) {
    case 'all':
      return true;
    case 'toRenew':
      return cardStatus(m, ref).kind !== 'active';
    case 'active':
      return isActiveAndOk(m, ref);
    case 'enrolledToRenew':
      return needsCard(m, ref) && enrolledBookings(m, bookings).length > 0;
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
  bookings: EventBooking[],
  filters: CardsFilters,
  sort: MemberSort,
  ref: Date,
): Member[] {
  const q = filters.search.trim().toLowerCase();
  const list = members.filter((m) => {
    if (filters.coverage !== 'all' && m.insuranceType !== filters.coverage) return false;
    if (!matchesStatus(m, filters.status, bookings, ref)) return false;
    if (!q) return true;
    return (
      m.childName.toLowerCase().includes(q) ||
      (m.parentName || '').toLowerCase().includes(q) ||
      (m.membershipCardNumber || '').toLowerCase().includes(q)
    );
  });
  return sortMembersList(list, sort.field, sort.dir);
}
