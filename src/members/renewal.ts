// "Rinnova tessera" e stato della tessera (redesign 2b-5d, SOC-23, SOC-26): stesse regole della finestra di prima.
import type {
  AssociationProfile,
  CardValidityType,
  CashTransaction,
  InsuranceType,
  Member,
  MemberCardRecord,
  PaymentMethod,
} from '../types';
import { calculateCardExpiryDate, isTessera365Eligible } from '../utils/csvExcelImporter';
import { membershipCardPrice, pendingCardNumberLabel } from '../utils/affiliation';
import { diffDays, parseAnyDate } from '../utils/notifications';
import { readAmount, type FormErrors } from '../events/reportForms';

export interface RenewalFormValues {
  issueDate: string;
  cardNumber: string;
  validity: CardValidityType;
  insurance: InsuranceType;
  amount: string;
  method: PaymentMethod;
  isPaid: boolean;
  recordCash: boolean;
  cashDate: string;
}

export type RenewalField = 'issueDate' | 'amount';

/** Giorni prima della scadenza in cui una tessera è "in scadenza". */
export const EXPIRING_DAYS = 60;

const effectiveValidity = (v: Pick<RenewalFormValues, 'issueDate' | 'validity'>): CardValidityType =>
  v.validity === 'tessera_365' && isTessera365Eligible(v.issueDate) ? 'tessera_365' : 'solare';

export function renewalFormFor(m: Member, profile: AssociationProfile, today: string): RenewalFormValues {
  return {
    issueDate: today,
    cardNumber: '',
    validity: isTessera365Eligible(today) ? 'tessera_365' : 'solare',
    insurance: m.insuranceType || 'Gold',
    amount: String(membershipCardPrice(profile, m.insuranceType)),
    method: 'Bonifico',
    isPaid: true,
    recordCash: true,
    cashDate: today,
  };
}

/** Cambiando la data, la Tessera 365 torna solare se l'emissione non la permette più. */
export function withRenewalIssueDate(v: RenewalFormValues, date: string): RenewalFormValues {
  const next = { ...v, issueDate: date };
  return { ...next, validity: effectiveValidity(next) };
}

export function renewalExpiry(v: RenewalFormValues): string {
  return v.issueDate ? calculateCardExpiryDate(v.issueDate, effectiveValidity(v)) : '';
}

export function validateRenewal(v: RenewalFormValues): FormErrors<RenewalField> {
  const errors: FormErrors<RenewalField> = {};
  if (!v.issueDate) errors.issueDate = 'members.renew.errors.issueDate';
  if (v.isPaid && v.recordCash) {
    const n = readAmount(v.amount);
    if (Number.isNaN(n) || n < 0) errors.amount = 'members.editor.errors.amount';
  }
  return errors;
}

/** Il socio rinnovato: la tessera di prima va nello storico (se aveva un numero), l'email di conferma va rifatta. */
export function renewedMember(m: Member, v: RenewalFormValues, profile: AssociationProfile, historyId: string): Member {
  const previous: MemberCardRecord[] = m.cardHistory || [];
  const cardHistory = m.membershipCardNumber
    ? [
        {
          id: historyId,
          cardNumber: m.membershipCardNumber,
          issueDate: m.cardIssueDate || 'Storico',
          expiryDate: m.expiryDate || '-',
          validityType: m.cardValidityType || 'solare',
          insuranceType: m.insuranceType,
        },
        ...previous,
      ]
    : previous;
  return {
    ...m,
    membershipCardNumber: v.cardNumber.trim() || pendingCardNumberLabel(profile),
    cardIssueDate: v.issueDate,
    expiryDate: renewalExpiry(v),
    cardValidityType: effectiveValidity(v),
    insuranceType: v.insurance,
    isPaid: v.isPaid,
    confirmationEmailSent: false,
    cardHistory,
  };
}

/** Incasso del rinnovo in cassa: solo se pagata, scelto e con una quota maggiore di zero. */
export function renewalTransaction(v: RenewalFormValues, m: Member): Omit<CashTransaction, 'id'> | null {
  const amount = readAmount(v.amount);
  if (!v.isPaid || !v.recordCash || Number.isNaN(amount) || amount <= 0) return null;
  return {
    date: v.cashDate,
    category: 'Tessere',
    income: amount,
    expense: null,
    method: v.method,
    memberId: m.id,
    relatedMemberName: m.childName,
    description: `Rinnovo Tessera ${effectiveValidity(v) === 'tessera_365' ? '365' : 'Annuale'} (${v.insurance}) - ${m.childName}`,
  };
}

export type CardStatusKind = 'missing' | 'expired' | 'unpaid' | 'noExpiry' | 'expiring' | 'active';
export interface CardStatus {
  kind: CardStatusKind;
  /** Giorni alla scadenza (negativi se scaduta), quando la scadenza c'è e conta. */
  days?: number;
}

/** Numero vuoto o segnaposto "in attesa" / "da assegnare" / "da mandare": la tessera non c'è ancora. */
const missingCard = (m: Member): boolean => {
  const n = (m.membershipCardNumber || '').trim().toLowerCase();
  return !n || n.includes('attesa') || n.includes('assegnare') || n.includes('mandare');
};

/** Stato della tessera, nell'ordine in cui conta: senza tessera, scaduta, da pagare, senza scadenza, in scadenza, attiva. */
export function cardStatus(m: Member, ref: Date): CardStatus {
  if (missingCard(m)) return { kind: 'missing' };
  const exp = parseAnyDate(m.expiryDate);
  const days = exp ? diffDays(exp, ref) : undefined;
  if (days !== undefined && days < 0) return { kind: 'expired', days };
  if (!m.isPaid) return { kind: 'unpaid' };
  if (days === undefined) return { kind: 'noExpiry' };
  if (days <= EXPIRING_DAYS) return { kind: 'expiring', days };
  return { kind: 'active', days };
}
