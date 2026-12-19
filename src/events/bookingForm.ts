// Modulo "Aggiungi iscritto" (redesign 2b-1e): valori come testo dei campi, conti della quota, controlli.
import type { EventDiscountType, EventItem, Member, PaymentMethod } from '../types';
import { calculateDiscountedEventPrice } from '../utils/finance';
import { amountOf, amountText } from './eventForm';
import type { FormErrors } from './reportForms';

export interface BookingFormValues {
  memberId: string;
  childName: string;
  parentName: string;
  parentEmail: string;
  parentPhone: string;
  addToMembers: boolean;
  discountType: EventDiscountType;
  discountValue: string;
  discountLabel: string;
  voucher: string;
  deposit: string;
  balance: string;
  depositPaid: boolean;
  balancePaid: boolean;
  method: PaymentMethod;
  extraInsurance: boolean;
  emailSent: boolean;
  recordCash: boolean;
  cashDate: string;
  notes: string;
}

export type BookingFormField = 'childName' | 'parentName' | 'discountValue' | 'voucher' | 'deposit' | 'balance';

const round2 = (n: number): number => Math.round(n * 100) / 100;
/** Importo usabile nei conti mentre si scrive: non valido o negativo vale 0. */
const safe = (raw: string): number => {
  const n = amountOf(raw);
  return Number.isNaN(n) || n < 0 ? 0 : n;
};

/** Quota da pagare: quota soci dell'evento − sconto − buono (stesso calcolo di oggi). */
export function netPrice(ev: EventItem, v: BookingFormValues): number {
  return calculateDiscountedEventPrice({
    basePrice: ev.memberPrice,
    discountType: v.discountType,
    discountValue: v.discountType === 'none' ? 0 : safe(v.discountValue),
    voucherUsed: safe(v.voucher),
  }).finalNetPrice;
}

export function newBookingForm(ev: EventItem, today: string): BookingFormValues {
  const base: BookingFormValues = {
    memberId: '',
    childName: '',
    parentName: '',
    parentEmail: '',
    parentPhone: '',
    addToMembers: true,
    discountType: ev.defaultDiscountType || 'none',
    discountValue: amountText(ev.defaultDiscountValue || 0),
    discountLabel: ev.defaultDiscountLabel || '',
    voucher: '',
    deposit: amountText(ev.depositDefault ?? Math.round(ev.memberPrice / 2)),
    balance: '0',
    depositPaid: true,
    balancePaid: false,
    method: 'Bonifico',
    extraInsurance: false,
    emailSent: false,
    recordCash: true,
    cashDate: today,
    notes: '',
  };
  return withPricing(ev, base);
}

/** Dopo un cambio di sconto o buono: la caparra non supera il dovuto, il saldo è il resto. */
export function withPricing(ev: EventItem, v: BookingFormValues): BookingFormValues {
  const net = netPrice(ev, v);
  const typed = safe(v.deposit);
  const deposit = Math.min(typed, net);
  return {
    ...v,
    deposit: deposit === typed ? v.deposit : amountText(deposit),
    balance: amountText(Math.max(0, round2(net - deposit))),
  };
}

/** La caparra scritta resta com'è finché non supera il dovuto; il saldo si aggiorna. */
export function withDeposit(ev: EventItem, v: BookingFormValues, raw: string): BookingFormValues {
  const n = amountOf(raw);
  if (Number.isNaN(n)) return { ...v, deposit: raw };
  return withPricing(ev, { ...v, deposit: raw });
}

/** Socio scelto dall'anagrafica: nomi e contatti copiati, buono da rimettere. Senza socio restano i nomi scritti. */
export function withMember(v: BookingFormValues, member: Member | undefined): BookingFormValues {
  if (!member) return { ...v, memberId: '', voucher: '' };
  return {
    ...v,
    memberId: member.id,
    childName: member.childName,
    parentName: member.parentName,
    parentEmail: member.parentEmail || '',
    parentPhone: member.parentPhone || '',
    voucher: '',
  };
}

const bad = (raw: string): boolean => {
  const n = amountOf(raw);
  return Number.isNaN(n) || n < 0;
};

/** `voucherCredit`: credito dei buoni regalo del socio scelto (pacchetto E-2). */
export function validateBooking(
  v: BookingFormValues,
  member: Member | undefined,
  voucherCredit = 0,
): FormErrors<BookingFormField> {
  const errors: FormErrors<BookingFormField> = {};
  if (!v.childName.trim()) errors.childName = 'events.bookingForm.errors.childName';
  if (!v.parentName.trim() && member?.isMinor !== false) errors.parentName = 'events.bookingForm.errors.parentName';
  if (v.discountType !== 'none') {
    if (bad(v.discountValue)) errors.discountValue = 'events.eventForm.errors.amount';
    else if (v.discountType === 'percent' && amountOf(v.discountValue) > 100) errors.discountValue = 'events.eventForm.errors.percent';
  }
  if (bad(v.voucher)) errors.voucher = 'events.eventForm.errors.amount';
  else if (amountOf(v.voucher) > (member ? voucherCredit : 0)) errors.voucher = 'events.bookingForm.errors.voucher';
  if (bad(v.deposit)) errors.deposit = 'events.eventForm.errors.amount';
  if (bad(v.balance)) errors.balance = 'events.eventForm.errors.amount';
  return errors;
}
