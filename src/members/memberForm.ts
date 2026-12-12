// Modulo "Nuovo socio" / "Modifica socio" (redesign 2b-5c, SOC-02, SOC-21): valori come testo dei campi e stesse regole di prima.
import type { AgeGroup, CardValidityType, CashTransaction, InsuranceType, Member, PaymentMethod } from '../types';
import { calculateCardExpiryDate, isTessera365Eligible } from '../utils/csvExcelImporter';
import { isMemberFormEmailSent } from '../utils/finance';
import { readAmount, type FormErrors } from '../events/reportForms';

export interface MemberFormValues {
  isAdult: boolean;
  childName: string;
  birthDate: string;
  birthPlace: string;
  group: AgeGroup;
  childFiscalCode: string;
  childAddress: string;
  parentName: string;
  parentFiscalCode: string;
  parentPhone: string;
  parentEmail: string;
  insurance: InsuranceType;
  cardNumber: string;
  issueDate: string;
  validity: CardValidityType;
  expiryDate: string;
  isPaid: boolean;
  /** Solo per il nuovo socio: incasso della tessera in cassa. */
  recordCash: boolean;
  cashAmount: string;
  method: PaymentMethod;
  cashDate: string;
  confirmationEmailSent: boolean;
  signedFormEmailSent: boolean;
  formSignedAndArchived: boolean;
  allergies: string;
  notesConditions: string;
  photoConsent: boolean;
  voucherBalance: string;
  voucherNotes: string;
}

export type MemberFormField = 'childName' | 'cashAmount' | 'voucherBalance';

const DEFAULT_GROUP: AgeGroup = '6-11';
const ADULT_GROUP: AgeGroup = 'Adulti';

/** "2026-03-05" → "05/03/2026" (la data di invio della mail per la firma si salva così). */
const italianDate = (iso: string): string => {
  const [y, m, d] = iso.split('-');
  return y && m && d ? `${d}/${m}/${y}` : iso;
};

/** La "Tessera 365" vale solo con emissione da settembre: altrimenti la formula è solare. */
const effectiveValidity = (issueDate: string, validity: CardValidityType): CardValidityType =>
  validity === 'tessera_365' && isTessera365Eligible(issueDate) ? 'tessera_365' : 'solare';

export function newMemberForm(today: string): MemberFormValues {
  return {
    isAdult: false,
    childName: '',
    birthDate: '',
    birthPlace: '',
    group: DEFAULT_GROUP,
    childFiscalCode: '',
    childAddress: '',
    parentName: '',
    parentFiscalCode: '',
    parentPhone: '',
    parentEmail: '',
    insurance: 'Gold',
    cardNumber: '',
    issueDate: today,
    validity: 'solare',
    expiryDate: calculateCardExpiryDate(today, 'solare'),
    isPaid: true,
    recordCash: false,
    cashAmount: '20',
    method: 'Bonifico',
    cashDate: today,
    confirmationEmailSent: false,
    signedFormEmailSent: false,
    formSignedAndArchived: false,
    allergies: '',
    notesConditions: '',
    photoConsent: true,
    voucherBalance: '0',
    voucherNotes: '',
  };
}

export function memberFormFrom(m: Member, today: string): MemberFormValues {
  return {
    ...newMemberForm(today),
    isAdult: m.isMinor === false,
    childName: m.childName || '',
    birthDate: m.birthDate || '',
    birthPlace: m.birthPlace || '',
    group: m.group || DEFAULT_GROUP,
    childFiscalCode: m.childFiscalCode || '',
    childAddress: m.childAddress || '',
    parentName: m.parentName || '',
    parentFiscalCode: m.parentFiscalCode || '',
    parentPhone: m.parentPhone || '',
    parentEmail: m.parentEmail || '',
    insurance: m.insuranceType || 'Gold',
    cardNumber: m.membershipCardNumber || '',
    issueDate: m.cardIssueDate || '',
    validity: m.cardValidityType || 'solare',
    expiryDate: m.expiryDate || '',
    isPaid: Boolean(m.isPaid),
    confirmationEmailSent: Boolean(m.confirmationEmailSent),
    signedFormEmailSent: isMemberFormEmailSent(m),
    formSignedAndArchived: Boolean(m.formSignedAndArchived),
    allergies: m.allergies || '',
    notesConditions: m.notesConditions || '',
    photoConsent: Boolean(m.photoConsent),
    voucherBalance: String(m.voucherBalance ?? 0),
    voucherNotes: m.voucherNotes || '',
  };
}

/** Adulto → gruppo "Adulti". Togliendo la spunta il nuovo socio torna a 6-11, la modifica lascia il gruppo. */
export function withAdult(v: MemberFormValues, isAdult: boolean, isNew: boolean): MemberFormValues {
  const group = isAdult ? ADULT_GROUP : isNew ? DEFAULT_GROUP : v.group;
  return { ...v, isAdult, group };
}

export function withIssueDate(v: MemberFormValues, date: string): MemberFormValues {
  const validity = effectiveValidity(date, v.validity);
  return { ...v, issueDate: date, validity, expiryDate: calculateCardExpiryDate(date, validity) };
}

/** Senza data di emissione si usa oggi, e la si salva: la scadenza non viene mai da una data che non si vede. */
export function withValidity(v: MemberFormValues, validity: CardValidityType, today: string): MemberFormValues {
  const issueDate = v.issueDate || today;
  return { ...v, issueDate, validity, expiryDate: calculateCardExpiryDate(issueDate, validity) };
}

const invalidAmount = (raw: string, emptyIsZero: boolean): boolean => {
  if (emptyIsZero && !raw.trim()) return false;
  const n = readAmount(raw);
  return Number.isNaN(n) || n < 0;
};

export function validateMemberForm(v: MemberFormValues, isNew: boolean): FormErrors<MemberFormField> {
  const errors: FormErrors<MemberFormField> = {};
  if (!v.childName.trim()) errors.childName = 'members.editor.errors.childName';
  if (isNew && v.isPaid && v.recordCash && invalidAmount(v.cashAmount, false))
    errors.cashAmount = 'members.editor.errors.amount';
  if (invalidAmount(v.voucherBalance, true)) errors.voucherBalance = 'members.editor.errors.amount';
  return errors;
}

const voucherOf = (raw: string): number => {
  const n = readAmount(raw);
  return Number.isNaN(n) || n < 0 ? 0 : n;
};

const EMPTY_MEMBER: Omit<Member, 'id'> = {
  childName: '',
  birthDate: '',
  birthPlace: '',
  group: DEFAULT_GROUP,
  childFiscalCode: '',
  childAddress: '',
  parentName: '',
  parentFiscalCode: '',
  parentPhone: '',
  parentEmail: '',
  membershipCardNumber: '',
  isPaid: true,
  expiryDate: '',
  insuranceType: 'Gold',
  photoConsent: true,
  allergies: '',
  notesConditions: '',
  formSignedAndArchived: false,
  needsLevelUp: false,
};

/** Formula e scadenza da salvare: per il nuovo socio la 365 solo se possibile; scadenza vuota → calcolata. */
const finalValidity = (v: MemberFormValues, isNew: boolean): CardValidityType =>
  isNew ? effectiveValidity(v.issueDate, v.validity) : v.validity;

/** Dati del socio da salvare: il modulo sopra la scheda esistente (storico tessere e altri campi restano). */
export function memberFromForm(v: MemberFormValues, existing: Member | undefined, today: string): Omit<Member, 'id'> {
  const base: Omit<Member, 'id'> = existing ? (({ id: _id, ...rest }) => rest)(existing) : EMPTY_MEMBER;
  const isNew = !existing;
  const validity = finalValidity(v, isNew);
  const childName = v.childName.trim();
  const childFiscalCode = v.childFiscalCode.trim().toUpperCase();
  const parentName = v.parentName.trim();
  const parentFiscalCode = v.parentFiscalCode.trim().toUpperCase();
  const issueDate = v.issueDate || (isNew ? today : '');
  return {
    ...base,
    isMinor: !v.isAdult,
    childName,
    birthDate: v.birthDate.trim(),
    birthPlace: v.birthPlace.trim(),
    group: v.group,
    childFiscalCode,
    childAddress: v.childAddress.trim(),
    parentName: v.isAdult && !parentName ? childName : parentName,
    parentFiscalCode: v.isAdult && !parentFiscalCode ? childFiscalCode : parentFiscalCode,
    parentPhone: v.parentPhone.trim(),
    parentEmail: v.parentEmail.trim(),
    membershipCardNumber: v.cardNumber.trim(),
    isPaid: v.isPaid,
    cardIssueDate: issueDate || undefined,
    cardValidityType: validity,
    expiryDate: v.expiryDate.trim() || (issueDate ? calculateCardExpiryDate(issueDate, validity) : ''),
    insuranceType: v.insurance,
    confirmationEmailSent: v.confirmationEmailSent,
    signedFormEmailSent: v.signedFormEmailSent,
    signedFormSentAt: v.signedFormEmailSent ? base.signedFormSentAt || italianDate(today) : undefined,
    formSignedAndArchived: v.formSignedAndArchived,
    allergies: v.allergies.trim(),
    notesConditions: v.notesConditions.trim(),
    photoConsent: v.photoConsent,
    voucherBalance: voucherOf(v.voucherBalance),
    voucherNotes: v.voucherNotes.trim(),
  };
}

/** Incasso della tessera del nuovo socio: solo se pagata, scelto e con una quota maggiore di zero. */
export function newMemberTransaction(
  v: MemberFormValues,
  memberId: string | undefined,
): Omit<CashTransaction, 'id'> | null {
  const amount = readAmount(v.cashAmount);
  if (!v.isPaid || !v.recordCash || Number.isNaN(amount) || amount <= 0) return null;
  const name = v.childName.trim();
  const kind = finalValidity(v, true) === 'tessera_365' ? '365' : 'Annuale';
  return {
    date: v.cashDate,
    category: 'Tessere',
    income: amount,
    expense: null,
    method: v.method,
    memberId,
    relatedMemberName: name,
    description: `Nuova Tessera ${kind} (${v.insurance}) - ${name}`,
  };
}
