import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { EventBooking, EventItem, Member } from '../types';
import {
  bookingWithDiscount,
  discountFormFrom,
  discountPreview,
  validateDiscount,
  voucherAvailable,
  voucherDelta,
} from './discountForm';

// Redesign tappa 2b-1f — quota, sconto e buono di un'iscrizione (EVE-27).

const ev = { id: 'ev-1', name: 'Uscita', memberPrice: 130 } as EventItem;
const bk: EventBooking = {
  id: 'bk-1', eventId: 'ev-1', eventName: 'Uscita', childName: 'Anna Rossi', parentName: 'Paola', confirmed: true,
  depositAmount: 70, balanceAmount: 60, isDepositPaid: true, isBalancePaid: false, totalPrice: 130, annualCardValid: true,
  extraInsurancePaid: false, paymentMethod: 'Bonifico',
};
const anna = { id: 'm-1', childName: 'Anna Rossi', voucherBalance: 20 } as Member;

describe('discountFormFrom', () => {
  it('quota base dell\'iscrizione, altrimenti quella dell\'evento, altrimenti il totale', () => {
    assert.equal(discountFormFrom({ ...bk, basePrice: 120 }, ev).basePrice, '120');
    assert.equal(discountFormFrom(bk, ev).basePrice, '130');
    assert.equal(discountFormFrom({ ...bk, totalPrice: 99 }, null).basePrice, '99');
  });
  it('sconto e buono dell\'iscrizione', () => {
    const v = discountFormFrom({ ...bk, discountType: 'percent', discountValue: 12.5, discountLabel: 'ISEE', voucherApplied: 10 }, ev);
    assert.deepEqual(v, { basePrice: '130', discountType: 'percent', discountValue: '12,5', discountLabel: 'ISEE', voucher: '10' });
    assert.equal(discountFormFrom(bk, ev).voucher, '');
  });
});

describe('buono', () => {
  const used = { ...bk, voucherApplied: 10 };
  it('disponibile = credito del socio + buono già usato', () => {
    assert.equal(voucherAvailable(used, anna), 30);
    assert.equal(voucherAvailable(used, undefined), 10);
    assert.equal(voucherAvailable(bk, undefined), 0);
  });
  it('30 su 30 disponibili va bene, 31 no', () => {
    const v = discountFormFrom(used, ev);
    assert.deepEqual(validateDiscount({ ...v, voucher: '30' }, 30), {});
    assert.equal(validateDiscount({ ...v, voucher: '31' }, 30).voucher, 'events.bookingForm.errors.voucher');
  });
  it('da 10 a 4: il socio riprende 6', () => {
    assert.equal(voucherDelta(used, { ...discountFormFrom(used, ev), voucher: '4' }), -6);
    assert.equal(voucherDelta(bk, { ...discountFormFrom(bk, ev), voucher: '5' }), 5);
  });
});

describe('validateDiscount', () => {
  const v = discountFormFrom(bk, ev);
  it('quota base e valore non validi, percentuale oltre 100', () => {
    assert.equal(validateDiscount({ ...v, basePrice: 'abc' }, 0).basePrice, 'events.eventForm.errors.amount');
    assert.equal(validateDiscount({ ...v, discountType: 'fixed', discountValue: '-3' }, 0).discountValue, 'events.eventForm.errors.amount');
    assert.equal(validateDiscount({ ...v, discountType: 'percent', discountValue: '120' }, 0).discountValue, 'events.eventForm.errors.percent');
    assert.equal(validateDiscount({ ...v, discountType: 'none', discountValue: 'abc' }, 0).discountValue, undefined);
  });
});

describe('bookingWithDiscount', () => {
  it('sconto fisso 80 su 130: dovuto 50, la caparra di 70 scende a 50 e il saldo è 0', () => {
    const v = { ...discountFormFrom(bk, ev), discountType: 'fixed' as const, discountValue: '80', discountLabel: ' Contributo ' };
    assert.equal(discountPreview(v).finalNetPrice, 50);
    const b = bookingWithDiscount(bk, v);
    assert.equal(b.totalPrice, 50);
    assert.equal(b.depositAmount, 50);
    assert.equal(b.balanceAmount, 0);
    assert.equal(b.discountAmount, 80);
    assert.equal(b.discountLabel, 'Contributo');
    assert.equal(b.basePrice, 130);
    assert.equal(b.voucherApplied, undefined);
  });
  it('sconto 10 % e buono 7: 130 − 13 − 7 = 110, caparra 70 e saldo 40', () => {
    const b = bookingWithDiscount(bk, { ...discountFormFrom(bk, ev), discountType: 'percent', discountValue: '10', voucher: '7' });
    assert.equal(b.totalPrice, 110);
    assert.equal(b.voucherApplied, 7);
    assert.equal(b.depositAmount, 70);
    assert.equal(b.balanceAmount, 40);
  });
  it('senza sconto: valore 0 e nessuna dicitura', () => {
    const b = bookingWithDiscount({ ...bk, discountLabel: 'Vecchia' }, { ...discountFormFrom(bk, ev), discountValue: '15', discountLabel: 'x' });
    assert.equal(b.discountType, 'none');
    assert.equal(b.discountValue, 0);
    assert.equal(b.discountLabel, undefined);
  });
});
