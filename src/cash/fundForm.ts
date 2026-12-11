import type { ArchivedFiscalYear, AssociationProfile, CashTransaction, CustomPaymentAccount } from '../types';
import { readAmount, type FormErrors } from '../events/reportForms';

// Redesign tappa 2b-2b — "Fondo iniziale e conti" (CAS-15). Stessi valori salvati della finestra di oggi.

export interface FundAccountRow {
  id: string;
  name: string;
  balance: string;
}

export interface FundFormValues {
  bank: string;
  cash: string;
  paypal: string;
  accounts: FundAccountRow[];
}

/** Quello che si salva: fondo totale, banca e contanti nello stato; PayPal e conti nel profilo. */
export interface FundValues {
  initialFund: number;
  initialFundBank: number;
  initialFundCash: number;
  initialFundPaypal: number;
  customPaymentAccounts: CustomPaymentAccount[];
}

export interface PreviousYearClosing {
  year: number;
  bank: number;
  cash: number;
  paypal: number;
  total: number;
}

const round2 = (n: number) => Math.round(n * 100) / 100;
const show = (n: number | undefined): string => String(Number.isFinite(n) ? n : 0).replace('.', ',');

/** Vuoto = 0; NaN se il testo non è un numero. I negativi valgono (conto in rosso). */
function amountOf(raw: string): number {
  return raw.trim() === '' ? 0 : readAmount(raw);
}

const orZero = (raw: string): number => {
  const n = amountOf(raw);
  return Number.isNaN(n) ? 0 : n;
};

export function fundFormFrom(
  initialFundBank: number,
  initialFundCash: number,
  profile: AssociationProfile,
): FundFormValues {
  return {
    bank: show(initialFundBank),
    cash: show(initialFundCash),
    paypal: show(profile.initialFundPaypal || 0),
    accounts: (profile.customPaymentAccounts || []).map((a) => ({
      id: a.id,
      name: a.name,
      balance: show(a.initialBalance),
    })),
  };
}

export function validateFund(v: FundFormValues): FormErrors<string> {
  const errors: FormErrors<string> = {};
  for (const field of ['bank', 'cash', 'paypal'] as const) {
    if (Number.isNaN(amountOf(v[field]))) errors[field] = 'cash.fund.errors.amount';
  }
  for (const a of v.accounts) {
    if (!a.name.trim()) errors[`name:${a.id}`] = 'cash.fund.errors.accountName';
    if (Number.isNaN(amountOf(a.balance))) errors[`balance:${a.id}`] = 'cash.fund.errors.amount';
  }
  return errors;
}

export function fundsFromForm(v: FundFormValues): FundValues {
  const bank = orZero(v.bank);
  const cash = orZero(v.cash);
  const paypal = orZero(v.paypal);
  const customPaymentAccounts = v.accounts.map((a) => ({
    id: a.id,
    name: a.name.trim(),
    initialBalance: orZero(a.balance),
  }));
  const customTotal = customPaymentAccounts.reduce((sum, a) => sum + a.initialBalance, 0);
  return {
    initialFund: round2(bank + cash + paypal + customTotal),
    initialFundBank: bank,
    initialFundCash: cash,
    initialFundPaypal: paypal,
    customPaymentAccounts,
  };
}

/** Totale mostrato mentre si scrive: un campo non valido conta 0. */
export function fundFormTotal(v: FundFormValues): number {
  return fundsFromForm(v).initialFund;
}

/** Saldi finali dell'anno prima, dall'archivio di questa associazione. */
export function previousYearClosing(
  archivedYears: readonly ArchivedFiscalYear[] | undefined,
  activeYear: number,
): PreviousYearClosing | null {
  const year = activeYear - 1;
  const archive = (archivedYears || []).find((a) => a && a.year === year);
  if (!archive) return null;
  const s = archive.summary;
  return {
    year,
    bank: s.finalBankBalance ?? 0,
    cash: s.finalCashBalance ?? 0,
    paypal: s.finalPaypalBalance ?? 0,
    total: s.finalTotalBalance ?? 0,
  };
}

/** Come oggi: riempie banca, PayPal e contanti; i conti personalizzati restano. */
export function withPreviousYear(v: FundFormValues, c: PreviousYearClosing): FundFormValues {
  return { ...v, bank: show(c.bank), cash: show(c.cash), paypal: show(c.paypal) };
}

/** Come "Azzera a € 0,00": cambia solo i campi, si salva con "Salva". */
export function withMainZero(v: FundFormValues): FundFormValues {
  return { ...v, bank: '0', cash: '0', paypal: '0' };
}

export function accountsWithMovements(transactions: readonly CashTransaction[]): Set<string> {
  const used = new Set<string>();
  for (const tx of transactions) if (tx.accountId) used.add(tx.accountId);
  return used;
}
