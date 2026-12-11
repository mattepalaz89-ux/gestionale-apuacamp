import type { CashCategory, CashTransaction, PaymentMethod } from '../types';
import { t, type MessageKey } from '../i18n';
import { formatIsoToDisplay } from '../utils/dates';
import { sortCashTransactions, type CashSortDirection, type CashSortField } from '../utils/finance';

// Redesign tappa 2b-2c — movimenti della Cassa (CAS-16, 19, 20): stesse regole del registro di oggi.

export type LedgerType = 'ALL' | 'INCOME' | 'EXPENSE';

export interface LedgerFilters {
  search: string;
  category: 'ALL' | CashCategory;
  method: 'ALL' | PaymentMethod;
  type: LedgerType;
}

export const NO_FILTERS: LedgerFilters = { search: '', category: 'ALL', method: 'ALL', type: 'ALL' };

/** I filtri che sul telefono stanno dietro "Filtri" (la ricerca è sempre visibile). */
export function activeFilterCount(f: LedgerFilters): number {
  return (f.category !== 'ALL' ? 1 : 0) + (f.method !== 'ALL' ? 1 : 0) + (f.type !== 'ALL' ? 1 : 0);
}

/** Qualcosa nasconde dei movimenti: serve "Togli i filtri". */
export function isFiltered(f: LedgerFilters): boolean {
  return activeFilterCount(f) > 0 || f.search.trim() !== '';
}

function matchesSearch(tx: CashTransaction, q: string): boolean {
  return [tx.description, tx.category, tx.method, tx.date, tx.relatedMemberName].some((field) =>
    (field || '').toLowerCase().includes(q),
  );
}

export function filterLedger(
  txs: CashTransaction[],
  f: LedgerFilters,
  field: CashSortField,
  dir: CashSortDirection,
): CashTransaction[] {
  const q = f.search.toLowerCase();
  const shown = txs.filter((tx) => {
    if (f.category !== 'ALL' && tx.category !== f.category) return false;
    if (f.method !== 'ALL' && tx.method !== f.method) return false;
    if (f.type === 'INCOME' && !((tx.income ?? 0) > 0)) return false;
    if (f.type === 'EXPENSE' && !((tx.expense ?? 0) > 0)) return false;
    return q ? matchesSearch(tx, q) : true;
  });
  return sortCashTransactions(shown, field, dir);
}

export interface LedgerSort {
  field: CashSortField;
  dir: CashSortDirection;
}

const TEXT_FIELDS: readonly CashSortField[] = ['category', 'description', 'method', 'type'];

/** Clic su un'intestazione: la stessa colonna inverte il verso; una nuova parte dalla A o dal più alto. */
export function nextSort(field: CashSortField, current: LedgerSort): LedgerSort {
  if (current.field === field) return { field, dir: current.dir === 'asc' ? 'desc' : 'asc' };
  return { field, dir: TEXT_FIELDS.includes(field) ? 'asc' : 'desc' };
}

const SORT_KEYS: [CashSortField, CashSortDirection, MessageKey][] = [
  ['date', 'desc', 'cash.ledger.sort.dateDesc'],
  ['date', 'asc', 'cash.ledger.sort.dateAsc'],
  ['category', 'asc', 'cash.ledger.sort.categoryAsc'],
  ['category', 'desc', 'cash.ledger.sort.categoryDesc'],
  ['description', 'asc', 'cash.ledger.sort.descriptionAsc'],
  ['description', 'desc', 'cash.ledger.sort.descriptionDesc'],
  ['method', 'asc', 'cash.ledger.sort.methodAsc'],
  ['method', 'desc', 'cash.ledger.sort.methodDesc'],
  ['type', 'asc', 'cash.ledger.sort.typeAsc'],
  ['type', 'desc', 'cash.ledger.sort.typeDesc'],
  ['amount', 'desc', 'cash.ledger.sort.amountDesc'],
  ['amount', 'asc', 'cash.ledger.sort.amountAsc'],
  ['income', 'desc', 'cash.ledger.sort.incomeDesc'],
  ['income', 'asc', 'cash.ledger.sort.incomeAsc'],
  ['expense', 'desc', 'cash.ledger.sort.expenseDesc'],
  ['expense', 'asc', 'cash.ledger.sort.expenseAsc'],
];

/** Le 16 scelte di "Ordina" di oggi, nello stesso ordine; `value` = "campo:verso". */
export const SORT_OPTIONS: readonly { value: string; field: CashSortField; dir: CashSortDirection; label: string }[] =
  SORT_KEYS.map(([field, dir, key]) => ({ value: `${field}:${dir}`, field, dir, label: t(key) }));

export interface LedgerTotals {
  income: number;
  expense: number;
  balance: number;
}

const round2 = (n: number) => Math.round(n * 100) / 100;

export function ledgerTotals(txs: CashTransaction[]): LedgerTotals {
  const income = round2(txs.reduce((sum, tx) => sum + (tx.income || 0), 0));
  const expense = round2(txs.reduce((sum, tx) => sum + (tx.expense || 0), 0));
  return { income, expense, balance: round2(income - expense) };
}

/** "15/05/2027". */
export function formatTxDate(date: string): string {
  return formatIsoToDisplay(date);
}
