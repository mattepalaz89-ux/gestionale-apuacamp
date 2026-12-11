import type {
  CashCategory,
  CashTransaction,
  PaymentMethod,
  RecurringExpenseDurationMode,
  RecurringExpenseFrequency,
  RecurringExpensePlan,
} from '../types';
import { t, tPlural, type MessageKey } from '../i18n';
import { readAmount, type FormErrors } from '../events/reportForms';
import { buildTransactionFromOccurrence, type EvaluatedRecurringExpensePlan } from '../utils/recurringExpenses';
import { isIsoDate } from './transactionForm';
import { formatTxDate } from './ledger';

// Redesign tappa 2b-2d — modulo "Nuova spesa ricorrente" (RIC-03) e riepilogo dei piani (RIC-01, 02).
// Stesse regole e stessi campi salvati del modulo di oggi; in più gli errori in chiaro.

export interface RecurringFormValues {
  title: string;
  amount: string;
  frequency: RecurringExpenseFrequency;
  startDate: string;
  durationMode: RecurringExpenseDurationMode;
  installments: string;
  endDate: string;
  category: CashCategory;
  method: PaymentMethod;
  /** "Registra subito le rate dell'anno" (attiva come oggi). */
  registerNow: boolean;
}

export type RecurringErrorField = 'title' | 'amount' | 'startDate' | 'installments' | 'endDate';

export function newRecurringForm(year: number): RecurringFormValues {
  return {
    title: '',
    amount: '',
    frequency: 'mensile',
    startDate: `${year}-01-15`,
    durationMode: 'numero_rate',
    installments: '6',
    endDate: `${year}-06-30`,
    category: 'Servizi esterni',
    method: 'Bonifico',
    registerNow: true,
  };
}

export type RecurringPresetKey = 'sixMonths' | 'bank' | 'accountant' | 'website';

interface RecurringPreset {
  label: MessageKey;
  title: MessageKey;
  amount: string;
  category: CashCategory;
  frequency: RecurringExpenseFrequency;
  durationMode: RecurringExpenseDurationMode;
  installments?: string;
}

/** I quattro modelli di oggi, nello stesso ordine. */
export const RECURRING_PRESETS: Record<RecurringPresetKey, RecurringPreset> = {
  sixMonths: {
    label: 'cash.recurring.presets.sixMonths.label',
    title: 'cash.recurring.presets.sixMonths.title',
    amount: '85,00',
    category: 'Acquisto Strumenti',
    frequency: 'mensile',
    durationMode: 'numero_rate',
    installments: '6',
  },
  bank: {
    label: 'cash.recurring.presets.bank.label',
    title: 'cash.recurring.presets.bank.title',
    amount: '12,00',
    category: 'Tasse e Formalità',
    frequency: 'mensile',
    durationMode: 'indeterminata',
  },
  accountant: {
    label: 'cash.recurring.presets.accountant.label',
    title: 'cash.recurring.presets.accountant.title',
    amount: '150,00',
    category: 'Servizi esterni',
    frequency: 'trimestrale',
    durationMode: 'indeterminata',
  },
  website: {
    label: 'cash.recurring.presets.website.label',
    title: 'cash.recurring.presets.website.title',
    amount: '90,00',
    category: 'Marketing',
    frequency: 'annuale',
    durationMode: 'indeterminata',
  },
};

export function withPreset(v: RecurringFormValues, key: RecurringPresetKey): RecurringFormValues {
  const p = RECURRING_PRESETS[key];
  return {
    ...v,
    title: t(p.title),
    amount: p.amount,
    category: p.category,
    frequency: p.frequency,
    durationMode: p.durationMode,
    installments: p.installments ?? v.installments,
  };
}

/** Numero di rate scritto: intero da 1 a 120, altrimenti null. */
function readInstallments(raw: string): number | null {
  if (!/^\s*\d+\s*$/.test(raw)) return null;
  const n = Number(raw);
  return n >= 1 && n <= 120 ? n : null;
}

export function validateRecurring(v: RecurringFormValues): FormErrors<RecurringErrorField> {
  const errors: FormErrors<RecurringErrorField> = {};
  if (!v.title.trim()) errors.title = 'cash.recurring.errors.title';
  if (!(readAmount(v.amount) > 0)) errors.amount = 'cash.recurring.errors.amount';
  if (!isIsoDate(v.startDate)) errors.startDate = 'cash.recurring.errors.startDate';
  if (v.durationMode === 'numero_rate' && readInstallments(v.installments) === null) {
    errors.installments = 'cash.recurring.errors.installments';
  }
  if (
    v.durationMode === 'fino_a_data' &&
    (!isIsoDate(v.endDate) || (isIsoDate(v.startDate) && v.endDate < v.startDate))
  ) {
    errors.endDate = 'cash.recurring.errors.endDate';
  }
  return errors;
}

/** Il piano da salvare: gli stessi campi che scriveva il modulo di oggi. */
export function recurringPlanFromForm(v: RecurringFormValues): Omit<RecurringExpensePlan, 'id'> {
  return {
    title: v.title.trim(),
    category: v.category,
    amount: readAmount(v.amount),
    method: v.method,
    frequency: v.frequency,
    durationMode: v.durationMode,
    startDate: v.startDate,
    maxInstallments: v.durationMode === 'numero_rate' ? (readInstallments(v.installments) ?? undefined) : undefined,
    endDate: v.durationMode === 'fino_a_data' ? v.endDate : undefined,
    active: true,
  };
}

/** Costo di tutte le rate (solo con "un numero di rate"); null se non si può calcolare. */
export function recurringFormTotal(v: RecurringFormValues): number | null {
  if (v.durationMode !== 'numero_rate') return null;
  const amount = readAmount(v.amount);
  const n = readInstallments(v.installments);
  if (!(amount > 0) || n === null) return null;
  return Math.round(amount * n * 100) / 100;
}

const FREQUENCY_KEYS: Record<RecurringExpenseFrequency, MessageKey> = {
  mensile: 'cash.recurring.frequency.mensile',
  bimestrale: 'cash.recurring.frequency.bimestrale',
  trimestrale: 'cash.recurring.frequency.trimestrale',
  semestrale: 'cash.recurring.frequency.semestrale',
  annuale: 'cash.recurring.frequency.annuale',
};

export const FREQUENCIES = Object.keys(FREQUENCY_KEYS) as readonly RecurringExpenseFrequency[];

export function frequencyName(f: RecurringExpenseFrequency): string {
  const key = FREQUENCY_KEYS[f];
  return key ? t(key) : f;
}

export function durationSummary(plan: RecurringExpensePlan): string {
  if (plan.durationMode === 'numero_rate' && plan.maxInstallments) {
    return tPlural('cash.recurring.duration.installments', plan.maxInstallments);
  }
  if (plan.durationMode === 'fino_a_data' && plan.endDate) {
    return t('cash.recurring.duration.until', { date: formatTxDate(plan.endDate) });
  }
  return t('cash.recurring.duration.endless');
}

export interface RecurringTotals {
  commitment: number;
  paid: number;
  remaining: number;
  unpaidCount: number;
}

const round2 = (n: number) => Math.round(n * 100) / 100;

export function recurringTotals(evaluated: readonly EvaluatedRecurringExpensePlan[]): RecurringTotals {
  return {
    commitment: round2(evaluated.reduce((acc, p) => acc + p.activeYearTotalAmount, 0)),
    paid: round2(evaluated.reduce((acc, p) => acc + p.activeYearPaidAmount, 0)),
    remaining: round2(evaluated.reduce((acc, p) => acc + p.activeYearRemainingAmount, 0)),
    unpaidCount: evaluated.reduce((acc, p) => acc + p.unpaidActiveYearOccurrences.length, 0),
  };
}

/** I movimenti di tutte le rate ancora da registrare, piano per piano (come "Contabilizza" di oggi). */
export function unpaidTransactions(evaluated: readonly EvaluatedRecurringExpensePlan[]): Omit<CashTransaction, 'id'>[] {
  return evaluated.flatMap((ep) =>
    ep.unpaidActiveYearOccurrences.map((occ) => buildTransactionFromOccurrence(ep.plan, occ)),
  );
}
