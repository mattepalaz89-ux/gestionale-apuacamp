import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { AppState, CashTransaction, IssuedReceipt, RecurringExpensePlan } from '../types';
import {
  captureRecurringRemoval,
  captureTransactionRemoval,
  captureTransactionRemovals,
  deleteTransactionsFromState,
  removeRecurringFromState,
  resetToEmpty2027,
  restoreRecurringRemoval,
  restoreTransactionRemoval,
  restoreTransactionRemovals,
} from './storage';

// Redesign tappa 2b-1d — Annulla dopo aver eliminato un costo o un compenso dell'evento.

const tx = (id: string, over: Partial<CashTransaction> = {}): CashTransaction =>
  ({ id, date: '2027-05-01', description: `Movimento ${id}`, expense: 20, relatedEventId: 'ev-1', ...over }) as unknown as CashTransaction;
const rc = (id: string, over: Partial<IssuedReceipt>): IssuedReceipt => ({ id, ...over }) as unknown as IssuedReceipt;

function populated(): AppState {
  const base = resetToEmpty2027(null, 2027);
  return {
    ...base,
    transactions: [tx('tx-a'), tx('tx-1'), tx('tx-b')],
    receipts: [rc('rc-1', { transactionId: 'tx-1' }), rc('rc-2', { transactionId: 'tx-b' }), rc('rc-3', {})],
  };
}
const snapshot = (s: AppState) => ({ transactions: s.transactions, receipts: s.receipts });

describe('eliminazione e ripristino di un movimento', () => {
  it('eliminazione + ripristino = stato iniziale (posizione e ricevuta collegata)', () => {
    const start = populated();
    const removal = captureTransactionRemoval(start, 'tx-1');
    assert.ok(removal);
    assert.deepEqual(removal.receiptIds, ['rc-1']);
    const removed = deleteTransactionsFromState(start, ['tx-1']);
    assert.notDeepEqual(snapshot(removed), snapshot(start));
    assert.deepEqual(snapshot(restoreTransactionRemoval(removed, removal)), snapshot(start));
  });

  it('un movimento che non esiste non si cattura', () => {
    assert.equal(captureTransactionRemoval(populated(), 'tx-nessuno'), null);
  });

  it("il ripristino conserva le modifiche fatte nel frattempo a un altro movimento", () => {
    const start = populated();
    const removal = captureTransactionRemoval(start, 'tx-1')!;
    const removed = deleteTransactionsFromState(start, ['tx-1']);
    const edited = {
      ...removed,
      transactions: removed.transactions.map((t) => (t.id === 'tx-b' ? { ...t, description: 'Corretto' } : t)),
    };
    const restored = restoreTransactionRemoval(edited, removal);
    assert.deepEqual(restored.transactions.map((t) => t.id), ['tx-a', 'tx-1', 'tx-b']);
    assert.equal(restored.transactions.find((t) => t.id === 'tx-b')?.description, 'Corretto');
  });

  it('due ripristini non duplicano il movimento', () => {
    const start = populated();
    const removal = captureTransactionRemoval(start, 'tx-1')!;
    const once = restoreTransactionRemoval(deleteTransactionsFromState(start, ['tx-1']), removal);
    const twice = restoreTransactionRemoval(once, removal);
    assert.deepEqual(snapshot(twice), snapshot(once));
  });

  it("una ricevuta collegata nel frattempo a un altro movimento non viene toccata", () => {
    const start = populated();
    const removal = captureTransactionRemoval(start, 'tx-1')!;
    const removed = deleteTransactionsFromState(start, ['tx-1']);
    const relinked = {
      ...removed,
      receipts: removed.receipts.map((r) => (r.id === 'rc-1' ? { ...r, transactionId: 'tx-a' } : r)),
    };
    const restored = restoreTransactionRemoval(relinked, removal);
    assert.equal(restored.receipts.find((r) => r.id === 'rc-1')?.transactionId, 'tx-a');
    assert.ok(restored.transactions.some((t) => t.id === 'tx-1'));
  });
});

// Redesign tappa 2b-2c — Annulla dopo aver eliminato uno o più movimenti dalla Cassa (scelta 21).

describe('eliminazione e ripristino di più movimenti', () => {
  it('eliminazione + ripristino = stato iniziale (ordine e ricevute collegate)', () => {
    const start = populated();
    const removals = captureTransactionRemovals(start, ['tx-b', 'tx-1']);
    assert.deepEqual(removals.map((r) => r.transaction.id), ['tx-1', 'tx-b']);
    const removed = deleteTransactionsFromState(start, ['tx-b', 'tx-1']);
    assert.deepEqual(removed.transactions.map((t) => t.id), ['tx-a']);
    assert.deepEqual(snapshot(restoreTransactionRemovals(removed, removals)), snapshot(start));
  });

  it('i movimenti che non esistono si ignorano', () => {
    assert.deepEqual(captureTransactionRemovals(populated(), ['tx-nessuno']), []);
    assert.deepEqual(captureTransactionRemovals(populated(), ['tx-a', 'tx-nessuno']).map((r) => r.transaction.id), ['tx-a']);
  });

  it('un movimento arrivato nel frattempo resta, e tornano i movimenti e le ricevute', () => {
    const start = populated();
    const removals = captureTransactionRemovals(start, ['tx-1', 'tx-b']);
    const removed = deleteTransactionsFromState(start, ['tx-1', 'tx-b']);
    const withNew = { ...removed, transactions: [tx('tx-new'), ...removed.transactions] };
    const restored = restoreTransactionRemovals(withNew, removals);
    assert.deepEqual(restored.transactions.map((t) => t.id).sort(), ['tx-1', 'tx-a', 'tx-b', 'tx-new']);
    assert.equal(restored.receipts.find((r) => r.id === 'rc-1')?.transactionId, 'tx-1');
    assert.equal(restored.receipts.find((r) => r.id === 'rc-2')?.transactionId, 'tx-b');
    assert.equal(restored.receipts.find((r) => r.id === 'rc-3')?.transactionId, undefined);
  });

  it('due ripristini non duplicano i movimenti', () => {
    const start = populated();
    const removals = captureTransactionRemovals(start, ['tx-1', 'tx-b']);
    const once = restoreTransactionRemovals(deleteTransactionsFromState(start, ['tx-1', 'tx-b']), removals);
    assert.deepEqual(snapshot(restoreTransactionRemovals(once, removals)), snapshot(once));
  });
});

// Redesign tappa 2b-2d — Annulla dopo aver eliminato un piano di spesa ricorrente (o dopo averlo creato con le sue rate).
describe('eliminazione e ripristino di un piano di spesa ricorrente', () => {
  const plan = (id: string): RecurringExpensePlan => ({ id, title: `Piano ${id}` }) as unknown as RecurringExpensePlan;
  const withPlans = (): AppState => ({
    ...populated(),
    recurringExpenses: [plan('rec-a'), plan('rec-1'), plan('rec-b')],
  });
  const all = (s: AppState) => ({ plans: s.recurringExpenses, ...snapshot(s) });

  it('solo il piano: i movimenti restano; il ripristino lo rimette nello stesso posto', () => {
    const start = withPlans();
    const removal = captureRecurringRemoval(start, 'rec-1');
    assert.ok(removal);
    assert.equal(removal.index, 1);
    assert.deepEqual(removal.transactions, []);
    const removed = removeRecurringFromState(start, 'rec-1');
    assert.deepEqual(removed.recurringExpenses.map((p) => p.id), ['rec-a', 'rec-b']);
    assert.deepEqual(snapshot(removed), snapshot(start));
    assert.deepEqual(all(restoreRecurringRemoval(removed, removal)), all(start));
  });

  it('piano con le sue rate: tornano anche i movimenti e le ricevute collegate', () => {
    const start = withPlans();
    const removal = captureRecurringRemoval(start, 'rec-1', ['tx-1', 'tx-b']);
    assert.ok(removal);
    assert.deepEqual(removal.transactions.map((r) => r.transaction.id), ['tx-1', 'tx-b']);
    const removed = removeRecurringFromState(start, 'rec-1', ['tx-1', 'tx-b']);
    assert.deepEqual(removed.transactions.map((t) => t.id), ['tx-a']);
    assert.equal(removed.receipts.find((r) => r.id === 'rc-1')?.transactionId, undefined);
    assert.deepEqual(all(restoreRecurringRemoval(removed, removal)), all(start));
  });

  it('un piano che non esiste non si cattura', () => {
    assert.equal(captureRecurringRemoval(withPlans(), 'rec-nessuno'), null);
  });

  it('due ripristini non duplicano il piano', () => {
    const start = withPlans();
    const removal = captureRecurringRemoval(start, 'rec-1', ['tx-1']);
    assert.ok(removal);
    const once = restoreRecurringRemoval(removeRecurringFromState(start, 'rec-1', ['tx-1']), removal);
    assert.deepEqual(all(restoreRecurringRemoval(once, removal)), all(once));
  });

  it('un piano creato nel frattempo resta', () => {
    const start = withPlans();
    const removal = captureRecurringRemoval(start, 'rec-1');
    assert.ok(removal);
    const removed = removeRecurringFromState(start, 'rec-1');
    const withNew = { ...removed, recurringExpenses: [plan('rec-new'), ...removed.recurringExpenses] };
    assert.deepEqual(
      restoreRecurringRemoval(withNew, removal).recurringExpenses.map((p) => p.id),
      ['rec-new', 'rec-1', 'rec-a', 'rec-b'],
    );
  });
});
