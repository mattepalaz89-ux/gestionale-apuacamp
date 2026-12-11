// Tessera dall'iscrizione (redesign 2b-1f, EVE-25): valori come testo dei campi e stesse regole di prima.
import type {
  AgeGroup,
  AssociationProfile,
  CardValidityType,
  CashTransaction,
  EventBooking,
  InsuranceType,
  Member,
  PaymentMethod,
} from '../types';
import { calculateCardExpiryDate, isTessera365Eligible } from '../utils/csvExcelImporter';
import { pendingCardNumberLabel } from '../utils/affiliation';
import { amountOf } from './eventForm';
import type { FormErrors } from './reportForms';

export interface CardFormValues {
  childName: string;
  birthDate: string;
  birthPlace: string;
  group: AgeGroup;
  childFiscalCode: string;
  parentName: string;
  parentPhone: string;
  parentEmail: string;
  cardNumber: string;
  insurance: InsuranceType;
  issueDate: string;
  validity: CardValidityType;
  expiryDate: string;
  cardPaid: boolean;
  recordCash: boolean;
  cardAmount: string;
  method: PaymentMethod;
  cashDate: string;
  allergies: string;
  notesConditions: string;
  photoConsent: boolean;
}

export type CardFormField = 'childName' | 'cardAmount';

/** La "Tessera 365" vale solo con emissione da settembre: altrimenti la formula è solare. */
const effectiveValidity = (issueDate: string, validity: CardValidityType): CardValidityType =>
  validity === 'tessera_365' && isTessera365Eligible(issueDate) ? 'tessera_365' : 'solare';

export function cardFormFrom(bk: EventBooking, member: Member | undefined, today: string): CardFormValues {
  const common = { cardAmount: '20', method: bk.paymentMethod || 'Bonifico', cashDate: today };
  if (member) {
    const issueDate = member.cardIssueDate || today;
    const validity = member.cardValidityType || 'solare';
    return {
      ...common,
      childName: member.childName,
      birthDate: member.birthDate || '',
      birthPlace: member.birthPlace || '',
      group: member.group || '6-11',
      childFiscalCode: member.childFiscalCode || '',
      parentName: member.parentName || bk.parentName || '',
      parentPhone: member.parentPhone || bk.parentPhone || '',
      parentEmail: member.parentEmail || bk.parentEmail || '',
      cardNumber: member.membershipCardNumber || '',
      insurance: member.insuranceType || 'Gold',
      issueDate,
      validity,
      expiryDate: member.expiryDate || calculateCardExpiryDate(issueDate, validity),
      cardPaid: member.isPaid,
      recordCash: false,
      allergies: member.allergies || '',
      notesConditions: member.notesConditions || bk.notes || '',
      photoConsent: member.photoConsent,
    };
  }
  const validity: CardValidityType = isTessera365Eligible(today) ? 'tessera_365' : 'solare';
  return {
    ...common,
    childName: bk.childName,
    birthDate: '',
    birthPlace: '',
    group: '6-11',
    childFiscalCode: '',
    parentName: bk.parentName || '',
    parentPhone: bk.parentPhone || '',
    parentEmail: bk.parentEmail || '',
    cardNumber: '',
    insurance: 'Gold',
    issueDate: today,
    validity,
    expiryDate: calculateCardExpiryDate(today, validity),
    cardPaid: true,
    recordCash: true,
    allergies: '',
    notesConditions: bk.notes || '',
    photoConsent: true,
  };
}

export function withIssueDate(v: CardFormValues, date: string): CardFormValues {
  const validity = effectiveValidity(date, v.validity);
  return { ...v, issueDate: date, validity, expiryDate: calculateCardExpiryDate(date, validity) };
}

export function withValidity(v: CardFormValues, validity: CardValidityType): CardFormValues {
  return { ...v, validity, expiryDate: calculateCardExpiryDate(v.issueDate, validity) };
}

export function validateCard(v: CardFormValues): FormErrors<CardFormField> {
  const errors: FormErrors<CardFormField> = {};
  if (!v.childName.trim()) errors.childName = 'events.cardForm.errors.childName';
  if (v.cardPaid && v.recordCash) {
    const n = amountOf(v.cardAmount);
    if (Number.isNaN(n) || n < 0) errors.cardAmount = 'events.eventForm.errors.amount';
  }
  return errors;
}

const finalValidity = (v: CardFormValues) => effectiveValidity(v.issueDate, v.validity);
const finalExpiry = (v: CardFormValues) => v.expiryDate.trim() || calculateCardExpiryDate(v.issueDate, finalValidity(v));

/** Dati del socio da salvare: quelli del modulo sopra la scheda esistente (indirizzo, buono, storico restano). */
export function memberFromCard(v: CardFormValues, existing: Member | undefined, profile: AssociationProfile): Omit<Member, 'id'> {
  const base: Omit<Member, 'id'> = existing
    ? (({ id: _id, ...rest }) => rest)(existing)
    : {
        childName: '',
        birthDate: '',
        birthPlace: '',
        group: '6-11',
        childFiscalCode: '',
        childAddress: '',
        parentName: '',
        parentFiscalCode: '',
        parentPhone: '',
        parentEmail: '',
        membershipCardNumber: '',
        isPaid: false,
        expiryDate: '',
        insuranceType: 'Gold',
        photoConsent: true,
        allergies: '',
        notesConditions: '',
        formSignedAndArchived: false,
        confirmationEmailSent: false,
      };
  return {
    ...base,
    childName: v.childName.trim(),
    birthDate: v.birthDate.trim(),
    birthPlace: v.birthPlace.trim(),
    group: v.group,
    childFiscalCode: v.childFiscalCode.trim().toUpperCase(),
    parentName: v.parentName.trim(),
    parentPhone: v.parentPhone.trim(),
    parentEmail: v.parentEmail.trim(),
    membershipCardNumber: v.cardNumber.trim() || pendingCardNumberLabel(profile),
    isPaid: v.cardPaid,
    cardIssueDate: v.issueDate,
    expiryDate: finalExpiry(v),
    cardValidityType: finalValidity(v),
    insuranceType: v.insurance,
    photoConsent: v.photoConsent,
    allergies: v.allergies.trim(),
    notesConditions: v.notesConditions.trim(),
  };
}

export function bookingFromCard(bk: EventBooking, v: CardFormValues, memberId: string): EventBooking {
  return {
    ...bk,
    memberId,
    childName: v.childName.trim(),
    parentName: v.parentName.trim(),
    parentPhone: v.parentPhone.trim(),
    parentEmail: v.parentEmail.trim(),
    annualCardValid: v.cardPaid,
  };
}

/** Incasso della tessera in cassa: solo se pagata, scelto e con una quota maggiore di zero. */
export function cardTransaction(v: CardFormValues, bk: EventBooking, memberId: string): Omit<CashTransaction, 'id'> | null {
  const amount = amountOf(v.cardAmount);
  if (!v.cardPaid || !v.recordCash || Number.isNaN(amount) || amount <= 0) return null;
  const name = v.childName.trim();
  return {
    date: v.cashDate,
    category: 'Tessere',
    income: amount,
    expense: null,
    method: v.method,
    memberId,
    bookingId: bk.id,
    relatedEventId: bk.eventId,
    relatedMemberName: name,
    description: `Tessera ${finalValidity(v) === 'tessera_365' ? '365' : 'Annuale'} (${v.insurance}) - ${name} (da Evento ${bk.eventName})`,
  };
}
