// Pacchetto E-2: moduli dei buoni regalo (nuovo buono, uso a mano) e vendita del buono (buono + entrata in Cassa).
import type { CashTransaction, GiftVoucher, Member, PaymentMethod } from '../types';
import { readAmount, type FormErrors } from '../events/reportForms';
import { nextVoucherProgressive, voucherCode } from './giftVouchers';

export interface VoucherFormValues {
  issueDate: string;
  amount: string;
  expiryDate: string;
  buyerMemberId: string;
  buyerName: string;
  beneficiaryMemberId: string;
  beneficiaryName: string;
  paymentMethod: PaymentMethod;
  notes: string;
}

export type VoucherFormField = 'issueDate' | 'amount' | 'expiryDate' | 'buyer' | 'beneficiary';

export function newVoucherForm(today: string): VoucherFormValues {
  return {
    issueDate: today,
    amount: '',
    expiryDate: '',
    buyerMemberId: '',
    buyerName: '',
    beneficiaryMemberId: '',
    beneficiaryName: '',
    paymentMethod: 'Contanti',
    notes: '',
  };
}

const positive = (raw: string) => {
  const n = readAmount(raw);
  return !Number.isNaN(n) && n > 0;
};

export function validateVoucherForm(v: VoucherFormValues): FormErrors<VoucherFormField> {
  const errors: FormErrors<VoucherFormField> = {};
  if (!v.issueDate) errors.issueDate = 'vouchers.form.errors.date';
  if (!positive(v.amount)) errors.amount = 'vouchers.form.errors.amount';
  if (v.expiryDate && v.issueDate && v.expiryDate < v.issueDate) errors.expiryDate = 'vouchers.form.errors.expiry';
  if (!v.buyerMemberId && !v.buyerName.trim()) errors.buyer = 'vouchers.form.errors.buyer';
  if (!v.beneficiaryMemberId && !v.beneficiaryName.trim()) errors.beneficiary = 'vouchers.form.errors.beneficiary';
  return errors;
}

const cents = (n: number) => Math.round(n * 100) / 100;

export interface VoucherSaleContext {
  vouchers: GiftVoucher[];
  members: Member[];
  makeId(prefix: string): string;
  nowIso: string;
}

/** Buono e sua entrata in Cassa (categoria «Altro»), collegati; l'entrata va a chi paga (per la ricevuta). */
export function buildGiftVoucherSale(
  v: VoucherFormValues,
  ctx: VoucherSaleContext,
): { voucher: GiftVoucher; transaction: CashTransaction } {
  const buyer = v.buyerMemberId ? ctx.members.find((m) => m.id === v.buyerMemberId) : undefined;
  const beneficiary = v.beneficiaryMemberId ? ctx.members.find((m) => m.id === v.beneficiaryMemberId) : undefined;
  const buyerName = buyer ? buyer.childName.trim() : v.buyerName.trim();
  const beneficiaryName = beneficiary ? beneficiary.childName.trim() : v.beneficiaryName.trim();
  const year = Number(v.issueDate.slice(0, 4));
  const progressive = nextVoucherProgressive(ctx.vouchers, year);
  const code = voucherCode(progressive, year);
  const amount = cents(readAmount(v.amount));
  const transaction: CashTransaction = {
    id: ctx.makeId('tx'),
    date: v.issueDate,
    category: 'Altro',
    income: amount,
    expense: null,
    method: v.paymentMethod,
    description: `Buono regalo ${code} per ${beneficiaryName}`,
    ...(buyer ? { memberId: buyer.id } : {}),
    relatedMemberName: buyerName,
  };
  const voucher: GiftVoucher = {
    id: ctx.makeId('gv'),
    code,
    year,
    progressive,
    issueDate: v.issueDate,
    amount,
    ...(v.expiryDate ? { expiryDate: v.expiryDate } : {}),
    ...(buyer ? { buyerMemberId: buyer.id } : {}),
    buyerName,
    ...(beneficiary ? { beneficiaryMemberId: beneficiary.id } : {}),
    beneficiaryName,
    paymentMethod: v.paymentMethod,
    transactionId: transaction.id,
    ...(v.notes.trim() ? { notes: v.notes.trim() } : {}),
    status: 'attivo',
    createdAt: ctx.nowIso,
    uses: [],
  };
  return { voucher, transaction };
}

export interface VoucherUseFormValues {
  date: string;
  amount: string;
  description: string;
}

export type VoucherUseFormField = keyof VoucherUseFormValues;

export function newVoucherUseForm(today: string): VoucherUseFormValues {
  return { date: today, amount: '', description: '' };
}

export function validateVoucherUseForm(v: VoucherUseFormValues, remaining: number): FormErrors<VoucherUseFormField> {
  const errors: FormErrors<VoucherUseFormField> = {};
  if (!v.date) errors.date = 'vouchers.form.errors.date';
  if (!positive(v.amount)) errors.amount = 'vouchers.form.errors.amount';
  else if (cents(readAmount(v.amount)) > remaining) errors.amount = 'vouchers.useForm.errors.tooMuch';
  if (!v.description.trim()) errors.description = 'vouchers.useForm.errors.description';
  return errors;
}
