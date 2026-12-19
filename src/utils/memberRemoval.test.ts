// Redesign 2b-5b: "Elimina socio" subito, con Annulla che rimette il socio e i suoi collegamenti.
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { AppState, CashTransaction, EventBooking, GadgetOrder, IssuedReceipt, Member } from '../types';
import { captureMemberRemoval, deleteMemberFromState, resetToEmpty2027, restoreMemberRemoval } from './storage';

const mem = (id: string, childName: string): Member => ({ id, childName }) as unknown as Member;
const tx = (id: string, over: Partial<CashTransaction> = {}): CashTransaction =>
  ({
    id,
    date: '2027-05-01',
    description: `Movimento ${id}`,
    income: 30,
    expense: null,
    ...over,
  }) as unknown as CashTransaction;
const bk = (id: string, memberId?: string): EventBooking =>
  ({ id, childName: 'Anna Rossi', memberId }) as unknown as EventBooking;
const go = (id: string, memberId?: string): GadgetOrder => ({ id, memberId }) as unknown as GadgetOrder;
const rc = (id: string, memberId?: string): IssuedReceipt => ({ id, memberId }) as unknown as IssuedReceipt;

function populated(): AppState {
  const base = resetToEmpty2027(null, 2027);
  return {
    ...base,
    members: [mem('m0', 'Primo'), mem('m1', 'Anna Rossi'), mem('m2', 'Ultimo')],
    transactions: [
      tx('tx-a', { memberId: 'm1' }),
      tx('tx-b', { memberId: 'm1', relatedMemberName: 'Altro nome' }),
      tx('tx-c', { memberId: 'm2' }),
      tx('tx-d'),
    ],
    bookings: [bk('bk-1', 'm1'), bk('bk-2', 'm2')],
    gadgetOrders: [go('go-1', 'm1')],
    receipts: [rc('rc-1', 'm1'), rc('rc-2')],
  };
}

const snapshot = (s: AppState) => ({
  members: s.members,
  transactions: s.transactions,
  bookings: s.bookings,
  gadgetOrders: s.gadgetOrders,
  receipts: s.receipts,
});

describe('eliminazione e ripristino di un socio', () => {
  it('elimina + ripristina = stato iniziale (posizione, memberId, nome del movimento)', () => {
    const start = populated();
    const removal = captureMemberRemoval(start, 'm1');
    assert.ok(removal);
    const removed = deleteMemberFromState(start, 'm1');
    assert.equal(removed.transactions[0].relatedMemberName, 'Anna Rossi');
    assert.deepEqual(snapshot(restoreMemberRemoval(removed, removal)), snapshot(start));
  });

  it('non tocca ciò che nel frattempo è stato ricollegato, cancellato o modificato', () => {
    const start = populated();
    const removal = captureMemberRemoval(start, 'm1')!;
    const removed = deleteMemberFromState(start, 'm1');
    const edited: AppState = {
      ...removed,
      bookings: removed.bookings.map((b) => (b.id === 'bk-1' ? { ...b, memberId: 'm2' } : b)),
      transactions: removed.transactions
        .filter((t) => t.id !== 'tx-b')
        .map((t) => (t.id === 'tx-a' ? { ...t, income: 45 } : t)),
    };
    const restored = restoreMemberRemoval(edited, removal);
    assert.deepEqual(
      restored.members.map((m) => m.id),
      ['m0', 'm1', 'm2'],
    );
    assert.equal(restored.bookings.find((b) => b.id === 'bk-1')?.memberId, 'm2');
    assert.equal(
      restored.transactions.some((t) => t.id === 'tx-b'),
      false,
    );
    const a = restored.transactions.find((t) => t.id === 'tx-a')!;
    assert.equal(a.income, 45);
    assert.equal(a.memberId, 'm1');
    assert.equal(a.relatedMemberName, undefined);
    assert.equal(restored.gadgetOrders[0].memberId, 'm1');
    assert.equal(restored.receipts?.[0].memberId, 'm1');
  });

  it("il nome scritto a mano dopo l'eliminazione resta", () => {
    const start = populated();
    const removal = captureMemberRemoval(start, 'm1')!;
    const removed = deleteMemberFromState(start, 'm1');
    const edited: AppState = {
      ...removed,
      transactions: removed.transactions.map((t) =>
        t.id === 'tx-a' ? { ...t, relatedMemberName: 'Scritto a mano' } : t,
      ),
    };
    assert.equal(restoreMemberRemoval(edited, removal).transactions[0].relatedMemberName, 'Scritto a mano');
  });

  it('socio già presente: stato invariato; id inesistente: nessuna fotografia', () => {
    const start = populated();
    const removal = captureMemberRemoval(start, 'm1')!;
    assert.equal(restoreMemberRemoval(start, removal), start);
    assert.equal(captureMemberRemoval(start, 'nessuno'), null);
  });

  it("con molti soci torna al massimo in fondo all'elenco", () => {
    const start = populated();
    const removal = captureMemberRemoval(start, 'm2')!;
    const removed = deleteMemberFromState(start, 'm2');
    const shorter: AppState = { ...removed, members: removed.members.slice(1) };
    assert.deepEqual(
      restoreMemberRemoval(shorter, removal).members.map((m) => m.id),
      ['m1', 'm2'],
    );
  });
});

describe('pacchetto E-2: buoni regalo del socio eliminato', () => {
  const withVouchers = (): AppState => ({
    ...populated(),
    giftVouchers: [
      {
        id: 'gv-1', code: 'BR-2027-001', year: 2027, progressive: 1, issueDate: '2027-01-01', amount: 50,
        buyerMemberId: 'm1', buyerName: 'Anna Rossi', beneficiaryMemberId: 'm1', beneficiaryName: 'Anna Rossi',
        status: 'attivo', uses: [],
      },
      {
        id: 'gv-2', code: 'BR-2027-002', year: 2027, progressive: 2, issueDate: '2027-01-01', amount: 20,
        buyerName: 'Zio', beneficiaryMemberId: 'm2', beneficiaryName: 'Ultimo', status: 'attivo', uses: [],
      },
    ],
  });

  it('il buono resta col nome, senza socio (in sospeso); «Annulla» lo ricollega', () => {
    const start = withVouchers();
    const removal = captureMemberRemoval(start, 'm1')!;
    const removed = deleteMemberFromState(start, 'm1');
    const v = removed.giftVouchers![0];
    assert.equal(v.beneficiaryMemberId, undefined);
    assert.equal(v.buyerMemberId, undefined);
    assert.equal(v.beneficiaryName, 'Anna Rossi');
    assert.deepEqual(removed.giftVouchers![1], start.giftVouchers![1]);
    assert.deepEqual(restoreMemberRemoval(removed, removal).giftVouchers, start.giftVouchers);
  });
});
