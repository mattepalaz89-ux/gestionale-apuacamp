// Moduli del report economico dell'evento (redesign 2b-1d): valori, controlli e voci dei menu.
import type { MessageKey } from '../i18n';
import type { CashCategory, PaymentMethod } from '../types';
import { parseAmount } from '../utils/finance';

export interface CostInput {
  description: string;
  amount: string;
  category: CashCategory;
  method: PaymentMethod;
  date: string;
}

export type FormErrors<K extends string> = Partial<Record<K, MessageKey>>;

/** Importo scritto dall'utente ("45,50", "€ 12", "1.234,56"); NaN se non è un numero. */
export function readAmount(raw: string): number {
  if (!/\d/.test(raw)) return NaN;
  return parseAmount(raw);
}

/** Quota del fondo cassa da salvare uscendo dal campo; null = niente da salvare (testo non valido o valore uguale). */
export function reserveToSave(draft: string, current: number | undefined): number | null {
  const value = draft.trim() === '' ? 0 : readAmount(draft);
  if (Number.isNaN(value)) return null;
  const next = Math.max(0, value);
  return next === (current ?? 0) ? null : next;
}

const amountError = (raw: string): MessageKey | undefined =>
  readAmount(raw) > 0 ? undefined : 'events.report.errors.amount';

export function validateCost(v: CostInput): FormErrors<'description' | 'amount'> {
  const errors: FormErrors<'description' | 'amount'> = {};
  if (!v.description.trim()) errors.description = 'events.report.errors.description';
  const amount = amountError(v.amount);
  if (amount) errors.amount = amount;
  return errors;
}

/** Le categorie dei costi di oggi (con "Acquisto Strumenti" mostrato come "Materiali"). */
export const COST_CATEGORIES: { value: CashCategory; label: MessageKey }[] = [
  { value: 'Evento', label: 'events.report.categories.event' },
  { value: 'SummerCamp', label: 'events.report.categories.summerCamp' },
  { value: 'Selva', label: 'events.report.categories.selva' },
  { value: 'Servizi esterni', label: 'events.report.categories.services' },
  { value: 'Acquisto Strumenti', label: 'events.report.categories.materials' },
  { value: 'Altro', label: 'events.report.categories.other' },
];

export const COST_METHODS: PaymentMethod[] = ['Bonifico', 'Contanti', 'POS', 'Paypal'];

export const methodLabel = (m: PaymentMethod): MessageKey =>
  (`events.report.methods.${m}` as MessageKey);
