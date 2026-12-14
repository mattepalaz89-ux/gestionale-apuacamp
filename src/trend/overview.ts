// Calcoli della pagina Andamento (redesign 2b-3): solo dati e funzioni che esistono già (spec §7.4).
import type {
  AssociationProfile,
  CashCategory,
  CashTransaction,
  EventBooking,
  InsuranceType,
  IssuedReceipt,
  Member,
  StaffMember,
  StaffThresholdsConfig,
} from '../types';
import { parseDayMonthYear, parseToIsoDate } from '../utils/dates';
import { calculateCategoryBreakdown, sortCashTransactions } from '../utils/finance';
import { diffDays, parseAnyDate } from '../utils/notifications';
import { calculateStaffAnnualSummary, type StaffAnnualSummary } from '../utils/staff';
import { getInsuranceDisplayLabel } from '../utils/digitalCard';

export interface MonthPoint {
  /** 1–12 */
  month: number;
  income: number;
  expense: number;
}

const round2 = (n: number) => Math.round(n * 100) / 100;

/** Entrate e uscite di ogni mese dell'anno; i movimenti senza una data leggibile contano in `undated`. */
export function monthlySeries(
  transactions: CashTransaction[],
  year: number,
): { months: MonthPoint[]; undated: number } {
  const months: MonthPoint[] = Array.from({ length: 12 }, (_, i) => ({ month: i + 1, income: 0, expense: 0 }));
  let undated = 0;
  for (const t of transactions) {
    const parts = parseDayMonthYear(t.date);
    if (!parts) {
      undated += 1;
      continue;
    }
    if (parts.year !== year) continue;
    const m = months[parts.month - 1];
    m.income = round2(m.income + (t.income || 0));
    m.expense = round2(m.expense + (t.expense || 0));
  }
  return { months, undated };
}

/** Il mese da mettere in evidenza: quello di oggi se l'anno è quello di oggi, altrimenti dicembre o gennaio. */
export function focusMonth(year: number, today: Date): number {
  const current = today.getFullYear();
  if (year === current) return today.getMonth() + 1;
  return year < current ? 12 : 1;
}

/** "Da incassare": saldi aperti degli eventi; le tessere da saldare arrivano già contate (`cardsToSettle`, patch C-1). */
export function pendingCollections(
  bookings: EventBooking[],
  cardsToSettleCount: number,
): { amount: number; bookings: number; unpaidCards: number } {
  const open = bookings.filter((b) => b.confirmed && !b.isBalancePaid && b.balanceAmount > 0);
  return {
    amount: round2(open.reduce((s, b) => s + b.balanceAmount, 0)),
    bookings: open.length,
    unpaidCards: cardsToSettleCount,
  };
}

const CARD_TYPES: readonly InsuranceType[] = ['Base', 'Summer', 'Gold', 'Platinum'];
const EXPIRING_DAYS = 30;

export function cardsOverview(
  members: Member[],
  profile: AssociationProfile,
  today: Date,
): {
  total: number;
  byType: { type: InsuranceType; label: string; count: number }[];
  expiring: number;
  expired: number;
} {
  let expiring = 0;
  let expired = 0;
  for (const m of members) {
    if (!m.isPaid) continue;
    const exp = parseAnyDate(m.expiryDate);
    if (!exp) continue;
    const days = diffDays(exp, today);
    if (days < 0) expired += 1;
    else if (days <= EXPIRING_DAYS) expiring += 1;
  }
  return {
    total: members.length,
    byType: CARD_TYPES.map((type) => ({
      type,
      label: getInsuranceDisplayLabel(type, profile),
      count: members.filter((m) => m.insuranceType === type).length,
    })),
    expiring,
    expired,
  };
}

/** Collaboratori vicini o oltre le soglie D.Lgs. 36/2021, dal totale più alto. */
export function staffOverview(
  staff: StaffMember[],
  transactions: CashTransaction[],
  year: number,
  thresholds?: Partial<StaffThresholdsConfig>,
): { count: number; attention: StaffAnnualSummary[] } {
  const attention = staff
    .map((s) => calculateStaffAnnualSummary(s, transactions, year, thresholds))
    .filter((s) => s.thresholdStatus !== 'ok')
    .sort((a, b) => b.cumulativeAnnualCompensation - a.cumulativeAnnualCompensation);
  return { count: staff.length, attention };
}

export function receiptsOverview(
  receipts: IssuedReceipt[],
  year: number,
): { issued: number; amount: number; cancelled: number } {
  const ofYear = receipts.filter((r) => r.year === year);
  const issued = ofYear.filter((r) => r.status !== 'annullata');
  return {
    issued: issued.length,
    amount: round2(issued.reduce((s, r) => s + (r.amount || 0), 0)),
    cancelled: ofYear.length - issued.length,
  };
}

export function topCategories(
  transactions: CashTransaction[],
  kind: 'income' | 'expense',
  limit = 5,
): { category: CashCategory; amount: number; share: number }[] {
  const { incomeCategories, expenseCategories } = calculateCategoryBreakdown(transactions);
  const rows = (kind === 'income' ? incomeCategories : expenseCategories).map((c) => ({
    category: c.category,
    amount: round2(kind === 'income' ? c.totalIncome : c.totalExpense),
  }));
  const total = rows.reduce((s, r) => s + r.amount, 0);
  if (total <= 0) return [];
  return rows.slice(0, limit).map((r) => ({ ...r, share: r.amount / total }));
}

/** I movimenti più recenti per data (anche con date scritte in modi diversi). */
/**
 * "Ultimi movimenti": dell'anno mostrato (date illeggibili escluse), i più recenti per data.
 * Nell'anno in corso solo fino a oggi: un movimento con data futura non è tra gli «ultimi».
 */
export function latestTransactions(
  transactions: CashTransaction[],
  year: number,
  today: Date,
  count = 5,
): CashTransaction[] {
  const todayIso = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
  const shown = transactions.filter((t) => {
    const iso = parseToIsoDate(t.date);
    return !!iso && Number(iso.slice(0, 4)) === year && (year !== today.getFullYear() || iso <= todayIso);
  });
  return sortCashTransactions(shown, 'date', 'desc').slice(0, count);
}
