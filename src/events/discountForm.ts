// Quota, sconto e buono di un'iscrizione (redesign 2b-1f, EVE-27): valori come testo e stesse regole di prima.
import type { EventBooking, EventDiscountType, EventItem } from '../types';
import { calculateDiscountedEventPrice } from '../utils/finance';
import { amountOf, amountText } from './eventForm';
import type { FormErrors } from './reportForms';

export interface DiscountFormValues {
  basePrice: string;
  discountType: EventDiscountType;
  discountValue: string;
  discountLabel: string;
  voucher: string;
}

export type DiscountFormField = 'basePrice' | 'discountValue' | 'voucher';

const safe = (raw: string): number => {
  const n = amountOf(raw);
  return Number.isNaN(n) || n < 0 ? 0 : n;
};
const bad = (raw: string): boolean => {
  const n = amountOf(raw);
  return Number.isNaN(n) || n < 0;
};

export function discountFormFrom(bk: EventBooking, ev: EventItem | null): DiscountFormValues {
  const base = bk.basePrice !== undefined && bk.basePrice > 0 ? bk.basePrice : ev?.memberPrice || bk.totalPrice;
  return {
    basePrice: amountText(base),
    discountType: bk.discountType || 'none',
    discountValue: amountText(bk.discountValue || 0),
    discountLabel: bk.discountLabel || '',
    voucher: bk.voucherApplied ? amountText(bk.voucherApplied) : '',
  };
}

/** Buono usabile: il credito dei buoni regalo del socio più quello che l'iscrizione usa già. */
export function voucherAvailable(bk: EventBooking, memberCredit: number): number {
  return Math.round(((memberCredit || 0) + (bk.voucherApplied || 0)) * 100) / 100;
}

export function discountPreview(v: DiscountFormValues): ReturnType<typeof calculateDiscountedEventPrice> {
  return calculateDiscountedEventPrice({
    basePrice: safe(v.basePrice),
    discountType: v.discountType,
    discountValue: v.discountType === 'none' ? 0 : safe(v.discountValue),
    voucherUsed: safe(v.voucher),
  });
}

export function validateDiscount(v: DiscountFormValues, available: number): FormErrors<DiscountFormField> {
  const errors: FormErrors<DiscountFormField> = {};
  if (bad(v.basePrice)) errors.basePrice = 'events.eventForm.errors.amount';
  if (v.discountType !== 'none') {
    if (bad(v.discountValue)) errors.discountValue = 'events.eventForm.errors.amount';
    else if (v.discountType === 'percent' && amountOf(v.discountValue) > 100) errors.discountValue = 'events.eventForm.errors.percent';
  }
  if (bad(v.voucher)) errors.voucher = 'events.eventForm.errors.amount';
  else if (amountOf(v.voucher) > available) errors.voucher = 'events.bookingForm.errors.voucher';
  return errors;
}

/** Iscrizione con la quota nuova: la caparra non supera il dovuto, il saldo è il resto. */
export function bookingWithDiscount(bk: EventBooking, v: DiscountFormValues): EventBooking {
  const calc = discountPreview(v);
  const withDiscount = v.discountType !== 'none';
  const deposit = Math.min(bk.depositAmount, calc.finalNetPrice);
  return {
    ...bk,
    basePrice: calc.basePrice,
    discountType: v.discountType,
    discountValue: withDiscount ? safe(v.discountValue) : 0,
    discountAmount: calc.discountAmount,
    discountLabel: withDiscount ? v.discountLabel.trim() : undefined,
    voucherApplied: calc.voucherApplied > 0 ? calc.voucherApplied : undefined,
    depositAmount: deposit,
    balanceAmount: Math.max(0, Math.round((calc.finalNetPrice - deposit) * 100) / 100),
    totalPrice: calc.finalNetPrice,
  };
}

/** Quanto buono in più (positivo) o in meno (negativo) usa l'iscrizione: il credito del socio cambia di conseguenza. */
export function voucherDelta(bk: EventBooking, v: DiscountFormValues): number {
  return discountPreview(v).voucherApplied - (bk.voucherApplied || 0);
}
