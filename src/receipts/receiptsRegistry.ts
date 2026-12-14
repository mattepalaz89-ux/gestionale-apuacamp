// Registro delle ricevute (redesign 2b-7, RCF-01…07): filtri, totali, incassi ancora senza ricevuta, regole 730.
import type { CashTransaction, IssuedReceipt, TaxDeductionRules } from '../types';
import type { MessageKey } from '../i18n';
import { DEFAULT_RECEIPT_NUMBER_FORMAT, DEFAULT_TAX_DEDUCTION_RULES } from '../utils/receipts';
import { parseToIsoDate } from '../utils/dates';

export type ReceiptStatusFilter = 'ALL' | 'emessa' | 'annullata';

export interface ReceiptFilters {
  year: number | 'ALL';
  status: ReceiptStatusFilter;
  query: string;
}

const fold = (s: string): string => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const words = (q: string): string[] => fold(q).split(/\s+/).filter(Boolean);

/** Anni con ricevute, dal più recente; l'anno attivo c'è sempre. */
export function receiptYears(receipts: IssuedReceipt[], activeYear: number): number[] {
  const years = new Set<number>([activeYear]);
  for (const r of receipts) if (Number.isFinite(r.year)) years.add(r.year);
  return [...years].sort((a, b) => b - a);
}

/** Come il registro di prima: stessi campi cercati (ora senza accenti), dal numero più recente. */
export function filterReceipts(receipts: IssuedReceipt[], f: ReceiptFilters): IssuedReceipt[] {
  const q = words(f.query);
  return receipts
    .filter((r) => {
      if (f.year !== 'ALL' && r.year !== f.year) return false;
      if (f.status !== 'ALL' && r.status !== f.status) return false;
      if (q.length === 0) return true;
      const text = fold(
        [r.number, r.payerName, r.payerFiscalCode, r.participantName, r.participantFiscalCode, r.description].join(' '),
      );
      return q.every((w) => text.includes(w));
    })
    .sort((a, b) => (a.year !== b.year ? b.year - a.year : b.progressive - a.progressive));
}

export function registryTotals(receipts: IssuedReceipt[]): { issued: number; cancelled: number; amount: number } {
  let issued = 0;
  let cancelled = 0;
  let amount = 0;
  for (const r of receipts) {
    if (r.status === 'annullata') cancelled += 1;
    else {
      issued += 1;
      amount += Number(r.amount) || 0;
    }
  }
  return { issued, cancelled, amount: Math.round(amount * 100) / 100 };
}

/** Entrate in cassa ancora senza ricevuta valida, dalla più recente: per "Nuova ricevuta › Incasso in cassa". */
export function incomeWithoutReceipt(
  transactions: CashTransaction[],
  receipts: IssuedReceipt[],
  query: string,
  limit = 8,
): CashTransaction[] {
  const issuedFor = new Set(
    receipts.filter((r) => r.status !== 'annullata' && r.transactionId).map((r) => r.transactionId),
  );
  const cancelledIds = new Set(receipts.filter((r) => r.status === 'annullata').map((r) => r.id));
  const q = words(query);
  return transactions
    .filter((t) => (Number(t.income) || 0) > 0)
    .filter((t) => !issuedFor.has(t.id) && (!t.receiptId || cancelledIds.has(t.receiptId)))
    .filter((t) => {
      if (q.length === 0) return true;
      const text = fold(`${t.description || ''} ${t.relatedMemberName || ''}`);
      return q.every((w) => text.includes(w));
    })
    .map((t, i) => ({ t, i, iso: parseToIsoDate(t.date) || '' }))
    .sort((a, b) => (a.iso === b.iso ? a.i - b.i : a.iso < b.iso ? 1 : -1))
    .slice(0, limit)
    .map((x) => x.t);
}

export interface NumberingRulesForm {
  format: string;
  minAge: string;
  maxAge: string;
  maxAmount: string;
}

export function numberingRulesFormFor(
  format: string | undefined,
  rules: TaxDeductionRules | undefined,
): NumberingRulesForm {
  const r = { ...DEFAULT_TAX_DEDUCTION_RULES, ...(rules || {}) };
  return {
    format: format || DEFAULT_RECEIPT_NUMBER_FORMAT,
    minAge: String(r.minAge),
    maxAge: String(r.maxAge),
    maxAmount: String(r.maxAnnualAmountPerChild),
  };
}

const num = (s: string): number => Number(String(s).replace(',', '.'));

/** Stesse regole del salvataggio di prima (valori di legge se un numero non si legge), più due controlli. */
export function numberingRulesFromForm(v: NumberingRulesForm): {
  receiptNumberFormat: string;
  taxDeductionRules: TaxDeductionRules;
  errors: { format?: MessageKey; ages?: MessageKey };
} {
  const receiptNumberFormat = v.format.trim() || DEFAULT_RECEIPT_NUMBER_FORMAT;
  const taxDeductionRules: TaxDeductionRules = {
    minAge: Math.max(0, num(v.minAge) || 5),
    maxAge: Math.max(1, num(v.maxAge) || 18),
    maxAnnualAmountPerChild: Math.max(0, num(v.maxAmount) || 210),
  };
  const errors: { format?: MessageKey; ages?: MessageKey } = {};
  if (!receiptNumberFormat.includes('{n}')) errors.format = 'receipts.rules.formatError';
  if (taxDeductionRules.minAge > taxDeductionRules.maxAge) errors.ages = 'receipts.rules.agesError';
  return { receiptNumberFormat, taxDeductionRules, errors };
}
