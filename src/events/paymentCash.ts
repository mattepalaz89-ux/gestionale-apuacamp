// Registrazione in cassa di caparra o saldo appena segnati pagati (redesign 2b-1f, EVE-24).
import type { CashTransaction, EventBooking, EventItem, PaymentMethod } from '../types';
import { todayIso } from '../utils/dates';

export interface PaymentCashPrompt {
  booking: EventBooking;
  kind: 'deposit' | 'balance';
  amount: number;
  method: PaymentMethod;
  date: string;
}

const cashCategory = (ev: EventItem): string =>
  ev.category === 'summer_camp' ? 'SummerCamp' : ev.category === 'selva' ? 'Selva' : 'Evento';

export function paymentTransaction(ev: EventItem, p: PaymentCashPrompt): Omit<CashTransaction, 'id'> {
  return {
    date: p.date || todayIso(),
    category: cashCategory(ev),
    income: p.amount,
    expense: null,
    method: p.method,
    bookingId: p.booking.id,
    memberId: p.booking.memberId,
    relatedEventId: ev.id,
    relatedMemberName: p.booking.childName,
    description: `${p.kind === 'deposit' ? 'Caparra' : 'Saldo'} ${ev.name} - ${p.booking.childName}`,
  };
}
