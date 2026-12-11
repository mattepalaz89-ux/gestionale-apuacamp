import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { EventBooking, EventItem } from '../types';
import { paymentTransaction, type PaymentCashPrompt } from './paymentCash';

// Redesign tappa 2b-1f — registrazione in cassa di caparra o saldo (EVE-24).

const ev = { id: 'ev-1', name: 'Uscita', category: 'rifugio' } as EventItem;
const booking = { id: 'bk-1', childName: 'Anna Rossi', memberId: 'm-1' } as EventBooking;
const prompt: PaymentCashPrompt = { booking, kind: 'deposit', amount: 70, method: 'POS', date: '2027-04-02' };

describe('paymentTransaction', () => {
  it('caparra: incasso collegato a iscrizione, socio ed evento', () => {
    const tx = paymentTransaction(ev, prompt);
    assert.deepEqual(tx, {
      date: '2027-04-02', category: 'Evento', income: 70, expense: null, method: 'POS', bookingId: 'bk-1', memberId: 'm-1',
      relatedEventId: 'ev-1', relatedMemberName: 'Anna Rossi', description: 'Caparra Uscita - Anna Rossi',
    });
  });
  it('categoria della cassa secondo il tipo di evento; saldo', () => {
    assert.equal(paymentTransaction({ ...ev, category: 'summer_camp' }, prompt).category, 'SummerCamp');
    assert.equal(paymentTransaction({ ...ev, category: 'selva' }, prompt).category, 'Selva');
    assert.equal(paymentTransaction(ev, { ...prompt, kind: 'balance' }).description, 'Saldo Uscita - Anna Rossi');
  });
  it('data vuota: oggi', () => {
    assert.match(paymentTransaction(ev, { ...prompt, date: '' }).date, /^\d{4}-\d{2}-\d{2}$/);
  });
});
