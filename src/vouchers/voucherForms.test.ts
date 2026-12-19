import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { GiftVoucher, Member } from '../types';
import {
  buildGiftVoucherSale,
  newVoucherForm,
  newVoucherUseForm,
  validateVoucherForm,
  validateVoucherUseForm,
  type VoucherFormValues,
} from './voucherForms';

const TODAY = '2027-05-15';
const anna = { id: 'm1', childName: 'Anna Rossi', parentName: 'Paola Rossi' } as Member;
const luca = { id: 'm2', childName: 'Luca Bianchi', parentName: 'Marco Bianchi' } as Member;

const filled = (over: Partial<VoucherFormValues> = {}): VoucherFormValues => ({
  ...newVoucherForm(TODAY),
  amount: '50',
  buyerName: 'Nonna Pina',
  beneficiaryMemberId: 'm1',
  ...over,
});

describe('modulo «Nuovo buono regalo»', () => {
  it('parte da oggi, contanti, senza scadenza', () => {
    const v = newVoucherForm(TODAY);
    assert.equal(v.issueDate, TODAY);
    assert.equal(v.paymentMethod, 'Contanti');
    assert.equal(v.expiryDate, '');
    assert.equal(v.amount, '');
  });
  it('vuole importo positivo, chi paga, a chi va e una data', () => {
    const e = validateVoucherForm({ ...newVoucherForm(TODAY), issueDate: '' });
    assert.deepEqual(Object.keys(e).sort(), ['amount', 'beneficiary', 'buyer', 'issueDate']);
    assert.equal(validateVoucherForm(filled({ amount: '0' })).amount, 'vouchers.form.errors.amount');
    assert.equal(validateVoucherForm(filled({ amount: 'abc' })).amount, 'vouchers.form.errors.amount');
    assert.deepEqual(validateVoucherForm(filled()), {});
    assert.deepEqual(validateVoucherForm(filled({ beneficiaryMemberId: '', beneficiaryName: 'Marta' })), {});
  });
  it('la scadenza non può venire prima della data', () => {
    assert.equal(validateVoucherForm(filled({ expiryDate: '2027-05-14' })).expiryDate, 'vouchers.form.errors.expiry');
    assert.deepEqual(validateVoucherForm(filled({ expiryDate: TODAY })), {});
  });
});

describe('vendita del buono', () => {
  let n = 0;
  const makeId = (prefix: string) => `${prefix}-${++n}`;
  const existing = [{ id: 'old', year: 2027, progressive: 4 } as GiftVoucher];

  it('crea buono ed entrata in Cassa collegati, con il codice successivo', () => {
    const { voucher, transaction } = buildGiftVoucherSale(filled({ amount: '50,5', buyerMemberId: 'm2' }), {
      vouchers: existing,
      members: [anna, luca],
      makeId,
      nowIso: '2027-05-15T10:00:00.000Z',
    });
    assert.equal(voucher.code, 'BR-2027-005');
    assert.equal(voucher.amount, 50.5);
    assert.equal(voucher.buyerMemberId, 'm2');
    assert.equal(voucher.buyerName, 'Luca Bianchi');
    assert.equal(voucher.beneficiaryMemberId, 'm1');
    assert.equal(voucher.beneficiaryName, 'Anna Rossi');
    assert.equal(voucher.status, 'attivo');
    assert.deepEqual(voucher.uses, []);
    assert.equal(voucher.transactionId, transaction.id);
    assert.equal(transaction.category, 'Altro');
    assert.equal(transaction.income, 50.5);
    assert.equal(transaction.expense, null);
    assert.equal(transaction.method, 'Contanti');
    assert.equal(transaction.date, TODAY);
    assert.equal(transaction.memberId, 'm2');
    assert.equal(transaction.relatedMemberName, 'Luca Bianchi');
    assert.equal(transaction.description, 'Buono regalo BR-2027-005 per Anna Rossi');
  });
  it('beneficiario non socio: buono in sospeso col nome; scadenza e note solo se scritte', () => {
    const { voucher, transaction } = buildGiftVoucherSale(
      filled({
        beneficiaryMemberId: '',
        beneficiaryName: ' Marta Neri ',
        notes: ' Compleanno ',
        expiryDate: '2027-12-31',
      }),
      { vouchers: [], members: [anna], makeId, nowIso: '2027-05-15T10:00:00.000Z' },
    );
    assert.equal('beneficiaryMemberId' in voucher, false);
    assert.equal(voucher.beneficiaryName, 'Marta Neri');
    assert.equal(voucher.notes, 'Compleanno');
    assert.equal(voucher.expiryDate, '2027-12-31');
    assert.equal(voucher.code, 'BR-2027-001');
    assert.equal('memberId' in transaction, false);
    assert.equal(transaction.relatedMemberName, 'Nonna Pina');
  });
});

describe('modulo «Registra un uso»', () => {
  it('vuole importo non oltre il residuo e una descrizione', () => {
    const v = { ...newVoucherUseForm(TODAY), amount: '20', description: 'Uscita in canoa' };
    assert.deepEqual(validateVoucherUseForm(v, 20), {});
    assert.equal(validateVoucherUseForm({ ...v, amount: '20,01' }, 20).amount, 'vouchers.useForm.errors.tooMuch');
    assert.equal(validateVoucherUseForm({ ...v, amount: '0' }, 20).amount, 'vouchers.form.errors.amount');
    assert.equal(
      validateVoucherUseForm({ ...v, description: ' ' }, 20).description,
      'vouchers.useForm.errors.description',
    );
    assert.equal(validateVoucherUseForm({ ...v, date: '' }, 20).date, 'vouchers.form.errors.date');
  });
});
