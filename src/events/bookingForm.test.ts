import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { netPrice, newBookingForm, validateBooking, withDeposit, withMember, withPricing } from './bookingForm';
import type { EventItem, Member } from '../types';

// Redesign tappa 2b-1e — modulo "Aggiungi iscritto".

const ev: EventItem = {
  id: 'ev-1', name: 'Uscita', category: 'rifugio', date: '2027-05-15', location: '', memberPrice: 130, nonMemberPrice: 150,
  depositDefault: 70, defaultDiscountType: 'percent', defaultDiscountValue: 10, defaultDiscountLabel: 'Fratelli', status: 'aperto',
};
const noDiscount: EventItem = { ...ev, defaultDiscountType: 'none', defaultDiscountValue: 0, defaultDiscountLabel: '' };
const member = (over: Partial<Member> = {}): Member =>
  ({ id: 'm-1', childName: 'Anna Rossi', parentName: 'Paola Rossi', parentEmail: 'p@x.it', parentPhone: '333', voucherBalance: 20, ...over }) as Member;

describe('newBookingForm', () => {
  it('quota 130 con sconto 10 %: caparra 70, saldo 47; caparra pagata, saldo no; cassa con la data di oggi', () => {
    const v = newBookingForm(ev, '2027-03-01');
    assert.equal(v.discountType, 'percent');
    assert.equal(v.discountValue, '10');
    assert.equal(v.discountLabel, 'Fratelli');
    assert.equal(v.deposit, '70');
    assert.equal(v.balance, '47');
    assert.equal(v.depositPaid, true);
    assert.equal(v.balancePaid, false);
    assert.equal(v.recordCash, true);
    assert.equal(v.addToMembers, true);
    assert.equal(v.cashDate, '2027-03-01');
    assert.equal(v.method, 'Bonifico');
    assert.equal(netPrice(ev, v), 117);
  });
  it('senza caparra proposta: metà della quota soci', () => {
    const v = newBookingForm({ ...noDiscount, depositDefault: undefined }, '2027-03-01');
    assert.equal(v.deposit, '65');
    assert.equal(v.balance, '65');
  });
});

describe('withPricing / withDeposit', () => {
  it('sconto del 100 %: caparra 0 e saldo 0', () => {
    const v = withPricing(ev, { ...newBookingForm(ev, '2027-03-01'), discountValue: '100' });
    assert.equal(v.deposit, '0');
    assert.equal(v.balance, '0');
  });
  it('un buono riduce il saldo', () => {
    const v = withPricing(noDiscount, { ...newBookingForm(noDiscount, '2027-03-01'), voucher: '20' });
    assert.equal(v.deposit, '70');
    assert.equal(v.balance, '40');
  });
  it('caparra oltre il dovuto: si ferma al dovuto', () => {
    const v = withDeposit(noDiscount, newBookingForm(noDiscount, '2027-03-01'), '200');
    assert.equal(v.deposit, '130');
    assert.equal(v.balance, '0');
  });
  it('"45," resta com\'è mentre si scrive; il saldo si aggiorna', () => {
    const v = withDeposit(noDiscount, newBookingForm(noDiscount, '2027-03-01'), '45,');
    assert.equal(v.deposit, '45,');
    assert.equal(v.balance, '85');
  });
  it('caparra svuotata: saldo pari al dovuto', () => {
    const v = withDeposit(noDiscount, newBookingForm(noDiscount, '2027-03-01'), '');
    assert.equal(v.deposit, '');
    assert.equal(v.balance, '130');
  });
});

describe('withMember', () => {
  it('copia nomi e contatti e azzera il buono', () => {
    const v = withMember({ ...newBookingForm(ev, '2027-03-01'), voucher: '5' }, member());
    assert.equal(v.memberId, 'm-1');
    assert.equal(v.childName, 'Anna Rossi');
    assert.equal(v.parentName, 'Paola Rossi');
    assert.equal(v.parentEmail, 'p@x.it');
    assert.equal(v.parentPhone, '333');
    assert.equal(v.voucher, '');
  });
  it('"Nuovo partecipante": nessun socio e nessun buono, i nomi scritti restano', () => {
    const v = withMember({ ...newBookingForm(ev, '2027-03-01'), memberId: 'm-1', childName: 'Luca', voucher: '5' }, undefined);
    assert.equal(v.memberId, '');
    assert.equal(v.childName, 'Luca');
    assert.equal(v.voucher, '');
  });
});

describe('validateBooking', () => {
  const filled = () => ({ ...newBookingForm(ev, '2027-03-01'), childName: 'Luca Bianchi', parentName: 'Marco Bianchi' });
  it('un modulo completo non ha errori', () => {
    assert.deepEqual(validateBooking(filled(), undefined), {});
  });
  it('nome e genitore obbligatori', () => {
    const e = validateBooking({ ...filled(), childName: ' ', parentName: '' }, undefined);
    assert.equal(e.childName, 'events.bookingForm.errors.childName');
    assert.equal(e.parentName, 'events.bookingForm.errors.parentName');
  });
  it('socio adulto: il genitore non serve', () => {
    assert.deepEqual(validateBooking({ ...filled(), parentName: '' }, member({ isMinor: false })), {});
  });
  it('buono oltre il disponibile o senza socio', () => {
    assert.equal(validateBooking({ ...filled(), voucher: '30' }, member()).voucher, 'events.bookingForm.errors.voucher');
    assert.equal(validateBooking({ ...filled(), voucher: '20' }, member()).voucher, undefined);
    assert.equal(validateBooking({ ...filled(), voucher: '5' }, undefined).voucher, 'events.bookingForm.errors.voucher');
  });
  it('importi non validi', () => {
    assert.equal(validateBooking({ ...filled(), deposit: 'abc' }, undefined).deposit, 'events.eventForm.errors.amount');
    assert.equal(validateBooking({ ...filled(), balance: '-1' }, undefined).balance, 'events.eventForm.errors.amount');
    assert.equal(validateBooking({ ...filled(), discountValue: '150' }, undefined).discountValue, 'events.eventForm.errors.percent');
  });
});
