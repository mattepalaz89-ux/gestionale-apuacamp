// Logica della lista iscritti di Eventi (redesign 2b-1b): funzioni pure, senza interfaccia.
import type { EventBooking, Member } from '../types';

export type PaymentState = 'paid' | 'deposit' | 'due';

/**
 * Stato del pagamento (scelta 8 del piano 2b-1):
 * pagato se la quota netta è ≤ 0 oppure se caparra (se > 0) e saldo (se > 0) sono pagati;
 * caparra versata se la caparra > 0 è pagata e il saldo > 0 no; altrimenti da pagare.
 */
export function paymentState(b: EventBooking): PaymentState {
  if ((b.totalPrice || 0) <= 0) return 'paid';
  const depositOk = (b.depositAmount || 0) <= 0 || b.isDepositPaid;
  const balanceOk = (b.balanceAmount || 0) <= 0 || b.isBalancePaid;
  if (depositOk && balanceOk) return 'paid';
  if ((b.depositAmount || 0) > 0 && b.isDepositPaid && !balanceOk) return 'deposit';
  return 'due';
}

const sameName = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** Socio dell'iscrizione: prima per memberId, poi per nome (maiuscole e spazi ai lati non contano). */
export function findBookingMember(b: EventBooking, members: Member[]): Member | undefined {
  if (b.memberId) {
    const byId = members.find((m) => m.id === b.memberId);
    if (byId) return byId;
  }
  return members.find((m) => sameName(m.childName || '', b.childName || ''));
}

export interface ParticipantNeeds {
  allergies: string;
  conditions: string;
  noPhoto: boolean;
  hasAny: boolean;
}

/** Bisogni speciali di un iscritto, confermato o no (scelta 9). */
export function participantNeeds(b: EventBooking, member: Member | undefined): ParticipantNeeds {
  const allergies = (member?.allergies || '').trim();
  const conditions = [member?.notesConditions, b.notes]
    .map((s) => (s || '').trim())
    .filter(Boolean)
    .join(' · ');
  const noPhoto = member ? !member.photoConsent : false;
  return { allergies, conditions, noPhoto, hasAny: Boolean(allergies || conditions || noPhoto) };
}

/** Link "tel:" per il pulsante Chiama: tiene il "+" iniziale e le cifre; null con meno di 6 cifre. */
export function telHref(phone: string | undefined): string | null {
  const raw = (phone || '').trim();
  const digits = raw.replace(/\D/g, '');
  if (digits.length < 6) return null;
  return `tel:${raw.startsWith('+') ? '+' : ''}${digits}`;
}

/** Omonimi (EVE-32): collega l'iscrizione al socio scelto; i contatti mancanti si prendono dalla sua scheda. */
export function linkBookingToMember(bk: EventBooking, m: Member): EventBooking {
  return {
    ...bk,
    memberId: m.id,
    parentName: bk.parentName || m.parentName,
    parentEmail: bk.parentEmail || m.parentEmail,
    parentPhone: bk.parentPhone || m.parentPhone,
    annualCardValid: !!m.isPaid,
  };
}
