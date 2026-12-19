import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { AppState, CashTransaction, EventBooking, IssuedReceipt } from '../types';
import { captureBookingRemoval, deleteBookingFromState, resetToEmpty2027, restoreBookingRemoval } from './storage';

const bk = (id: string, childName: string): EventBooking => ({
  id, eventId: 'ev-1', eventName: 'Uscita', childName, parentName: 'Genitore',
  confirmed: true, depositAmount: 30, balanceAmount: 70, isDepositPaid: true, isBalancePaid: false,
  totalPrice: 100, annualCardValid: false, extraInsurancePaid: false, paymentMethod: 'Bonifico',
});
const tx = (id: string, bookingId?: string): CashTransaction =>
  ({ id, date: '2027-05-01', description: `Movimento ${id}`, amount: 30, type: 'entrata', bookingId }) as unknown as CashTransaction;
const rc = (id: string, over: Partial<IssuedReceipt>): IssuedReceipt => ({ id, ...over }) as unknown as IssuedReceipt;

function populated(): AppState {
  const base = resetToEmpty2027(null, 2027);
  return {
    ...base,
    bookings: [bk('bk-0', 'Primo'), bk('bk-1', 'Anna Rossi'), bk('bk-2', 'Ultimo')],
    transactions: [tx('tx-a'), tx('tx-1', 'bk-1'), tx('tx-b'), tx('tx-2', 'bk-1'), tx('tx-c', 'bk-2')],
    receipts: [
      rc('rc-1', { bookingId: 'bk-1', transactionId: 'tx-1' }),
      rc('rc-2', { transactionId: 'tx-2' }),
      rc('rc-3', { bookingId: 'bk-2' }),
    ],
  };
}

const snapshot = (s: AppState) => ({ bookings: s.bookings, transactions: s.transactions, receipts: s.receipts });

for (const alsoDelete of [false, true]) {
  describe(`ritiro e ripristino di un'iscrizione (movimenti ${alsoDelete ? 'eliminati' : 'tenuti'})`, () => {
    it('ritiro + ripristino = stato iniziale', () => {
      const start = populated();
      const removal = captureBookingRemoval(start, 'bk-1');
      assert.ok(removal);
      const removed = deleteBookingFromState(start, 'bk-1', alsoDelete);
      assert.notDeepEqual(snapshot(removed), snapshot(start));
      assert.deepEqual(snapshot(restoreBookingRemoval(removed, removal)), snapshot(start));
    });

    it("il ripristino conserva una modifica fatta dopo a un'altra iscrizione", () => {
      const start = populated();
      const removal = captureBookingRemoval(start, 'bk-1')!;
      const removed = deleteBookingFromState(start, 'bk-1', alsoDelete);
      const edited: AppState = {
        ...removed,
        bookings: removed.bookings.map((b) => (b.id === 'bk-2' ? { ...b, isBalancePaid: true } : b)),
      };
      const restored = restoreBookingRemoval(edited, removal);
      assert.equal(restored.bookings.find((b) => b.id === 'bk-2')?.isBalancePaid, true);
      assert.deepEqual(restored.bookings.map((b) => b.id), ['bk-0', 'bk-1', 'bk-2']);
    });

    it('chiamato due volte non duplica nulla', () => {
      const start = populated();
      const removal = captureBookingRemoval(start, 'bk-1')!;
      const once = restoreBookingRemoval(deleteBookingFromState(start, 'bk-1', alsoDelete), removal);
      assert.deepEqual(snapshot(restoreBookingRemoval(once, removal)), snapshot(start));
    });
  });
}

describe('captureBookingRemoval', () => {
  it('id inesistente → null', () => {
    assert.equal(captureBookingRemoval(populated(), 'non-esiste'), null);
  });
  it("conserva solo i movimenti e le ricevute dell'iscrizione", () => {
    const removal = captureBookingRemoval(populated(), 'bk-1')!;
    assert.deepEqual(removal.transactions.map((t) => t.id), ['tx-1', 'tx-2']);
    assert.deepEqual(removal.receipts.map((r) => r.id), ['rc-1', 'rc-2']);
    assert.equal(removal.index, 1);
  });
});

describe('il ripristino tocca solo i collegamenti', () => {
  it('una modifica fatta dopo a un movimento tenuto e a una ricevuta resta', () => {
    const start = populated();
    const removal = captureBookingRemoval(start, 'bk-1')!;
    const removed = deleteBookingFromState(start, 'bk-1', false);
    const edited: AppState = {
      ...removed,
      transactions: removed.transactions.map((t) => (t.id === 'tx-1' ? { ...t, description: 'Corretto' } : t)),
      receipts: removed.receipts.map((r) => (r.id === 'rc-1' ? ({ ...r, number: '7' } as IssuedReceipt) : r)),
    };
    const restored = restoreBookingRemoval(edited, removal);
    const t1 = restored.transactions.find((t) => t.id === 'tx-1')!;
    assert.equal(t1.description, 'Corretto');
    assert.equal(t1.bookingId, 'bk-1');
    const r1 = restored.receipts.find((r) => r.id === 'rc-1') as unknown as { number: string; bookingId: string };
    assert.equal(r1.number, '7');
    assert.equal(r1.bookingId, 'bk-1');
  });
});

describe('pacchetto E-2: buono regalo usato nell’iscrizione', () => {
  const withVoucher = (): AppState => ({
    ...populated(),
    giftVouchers: [
      {
        id: 'gv-1', code: 'BR-2027-001', year: 2027, progressive: 1, issueDate: '2027-01-01', amount: 50,
        buyerName: 'Nonna', beneficiaryMemberId: 'm1', beneficiaryName: 'Anna Rossi', status: 'attivo',
        uses: [
          { id: 'u-1', date: '2027-05-01', amount: 20, description: 'Uscita', bookingId: 'bk-1' },
          { id: 'u-2', date: '2027-05-01', amount: 10, description: 'Altro', bookingId: 'bk-2' },
        ],
      },
    ],
  });

  it('ritirando l’iscrizione il credito torna, «Annulla» lo riprende', () => {
    const start = withVoucher();
    const removal = captureBookingRemoval(start, 'bk-1')!;
    const removed = deleteBookingFromState(start, 'bk-1');
    assert.deepEqual(removed.giftVouchers![0].uses.map((u) => u.id), ['u-2']);
    assert.deepEqual(restoreBookingRemoval(removed, removal).giftVouchers, start.giftVouchers);
  });

  it('se nel frattempo il buono è stato tolto, il ripristino non lo ricrea', () => {
    const start = withVoucher();
    const removal = captureBookingRemoval(start, 'bk-1')!;
    const removed = { ...deleteBookingFromState(start, 'bk-1'), giftVouchers: [] };
    assert.deepEqual(restoreBookingRemoval(removed, removal).giftVouchers, []);
  });
});
