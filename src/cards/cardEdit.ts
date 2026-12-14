// "Modifica tessera" / "Assegna numero" (redesign 2b-6a, TES-05, TES-06): stesse regole della finestra di CardsView.
import type {
  AssociationProfile,
  CardValidityType,
  CashTransaction,
  InsuranceType,
  Member,
  PaymentMethod,
} from '../types';
import { calculateCardExpiryDate, isTessera365Eligible } from '../utils/csvExcelImporter';
import { membershipCardPrice, pendingCardNumberLabel } from '../utils/affiliation';
import { getInsuranceDisplayLabel } from '../utils/digitalCard';
import { formatIsoToDisplay } from '../utils/dates';
import { readAmount, type FormErrors } from '../events/reportForms';

export interface CardEditValues {
  cardNumber: string;
  insurance: InsuranceType;
  validity: CardValidityType;
  issueDate: string;
  /** Si ricalcola cambiando data o formula, ma si può scrivere a mano. */
  expiryDate: string;
  isPaid: boolean;
  archivePrevious: boolean;
  recordCash: boolean;
  amount: string;
  method: PaymentMethod;
  cashDate: string;
}

export type CardEditField = 'issueDate' | 'amount';

const effective = (issueDate: string, validity: CardValidityType): CardValidityType =>
  validity === 'tessera_365' && isTessera365Eligible(issueDate) ? 'tessera_365' : 'solare';

export function cardEditFormFor(m: Member, profile: AssociationProfile, today: string): CardEditValues {
  const issueDate = m.cardIssueDate || today;
  const validity = effective(issueDate, m.cardValidityType || 'solare');
  return {
    cardNumber: m.membershipCardNumber || '',
    insurance: m.insuranceType || 'Gold',
    validity,
    issueDate,
    expiryDate: formatIsoToDisplay(m.expiryDate) || calculateCardExpiryDate(issueDate, validity),
    isPaid: m.isPaid,
    archivePrevious: false,
    recordCash: false,
    amount: String(membershipCardPrice(profile, m.insuranceType)),
    method: 'Bonifico',
    cashDate: today,
  };
}

export function withCardIssueDate(v: CardEditValues, issueDate: string): CardEditValues {
  const validity = effective(issueDate, v.validity);
  return {
    ...v,
    issueDate,
    validity,
    expiryDate: issueDate ? calculateCardExpiryDate(issueDate, validity) : v.expiryDate,
  };
}

export function withCardValidity(v: CardEditValues, validity: CardValidityType): CardEditValues {
  return { ...v, validity, expiryDate: v.issueDate ? calculateCardExpiryDate(v.issueDate, validity) : v.expiryDate };
}

export function validateCardEdit(v: CardEditValues): FormErrors<CardEditField> {
  const errors: FormErrors<CardEditField> = {};
  if (!v.issueDate) errors.issueDate = 'members.renew.errors.issueDate';
  if (v.isPaid && v.recordCash) {
    const n = readAmount(v.amount);
    if (Number.isNaN(n) || n < 0) errors.amount = 'members.editor.errors.amount';
  }
  return errors;
}

/** La tessera salvata: la precedente va nello storico solo se scelto (e se aveva un numero). */
export function editedCard(m: Member, v: CardEditValues, profile: AssociationProfile, historyId: string): Member {
  const validity = effective(v.issueDate, v.validity);
  const previous = m.cardHistory || [];
  const cardHistory =
    v.archivePrevious && m.membershipCardNumber
      ? [
          {
            id: historyId,
            cardNumber: m.membershipCardNumber,
            issueDate: m.cardIssueDate || 'Storico',
            expiryDate: m.expiryDate || '-',
            validityType: m.cardValidityType || ('solare' as const),
            insuranceType: m.insuranceType,
          },
          ...previous,
        ]
      : previous;
  return {
    ...m,
    membershipCardNumber: v.cardNumber.trim() || pendingCardNumberLabel(profile),
    insuranceType: v.insurance,
    cardValidityType: validity,
    cardIssueDate: v.issueDate,
    expiryDate: v.expiryDate.trim() || calculateCardExpiryDate(v.issueDate, validity),
    isPaid: v.isPaid,
    cardHistory,
  };
}

/** Incasso della quota: solo se pagata, scelto e con una quota maggiore di zero (causale di prima). */
export function cardEditTransaction(
  v: CardEditValues,
  m: Member,
  profile: AssociationProfile,
): Omit<CashTransaction, 'id'> | null {
  const amount = readAmount(v.amount);
  if (!v.isPaid || !v.recordCash || Number.isNaN(amount) || amount <= 0) return null;
  const kind = effective(v.issueDate, v.validity) === 'tessera_365' ? 'Tessera 365' : 'Solare';
  return {
    date: v.cashDate,
    category: 'Tessere',
    income: amount,
    expense: null,
    method: v.method,
    memberId: m.id,
    relatedMemberName: m.childName,
    description: `Quota Tessera ${getInsuranceDisplayLabel(v.insurance, profile)} (${kind}) - ${m.childName}`,
  };
}
