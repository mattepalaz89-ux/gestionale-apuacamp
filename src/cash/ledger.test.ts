import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { CashTransaction } from '../types';
import {
  NO_FILTERS,
  SORT_OPTIONS,
  activeFilterCount,
  filterLedger,
  formatTxDate,
  isFiltered,
  ledgerTotals,
  nextSort,
} from './ledger';

// Redesign tappa 2b-2c — movimenti della Cassa (CAS-16, 19, 20): stesse regole del registro di oggi.

const tx = (id: string, over: Partial<CashTransaction> = {}): CashTransaction => ({
  id,
  date: '2027-05-01',
  category: 'Evento',
  method: 'Bonifico',
  description: `Movimento ${id}`,
  income: 10,
  expense: null,
  ...over,
});

const txs: CashTransaction[] = [
  tx('a', { date: '2027-05-15', description: 'Quota rifugio', income: 120, relatedMemberName: 'Anna Rossi' }),
  tx('b', {
    date: '2027-04-02',
    category: 'Staff',
    method: 'Contanti',
    description: 'Compenso guida',
    income: null,
    expense: 80,
  }),
  tx('c', { date: '2027-06-20', category: 'Tessere', method: 'Paypal', description: 'Tessera', income: 15 }),
  tx('d', {
    date: '2027-01-10',
    category: 'Marketing',
    method: 'POS',
    description: 'Volantini',
    income: null,
    expense: 40.5,
  }),
];
const ids = (list: CashTransaction[]) => list.map((t) => t.id);

describe('filtri dei movimenti', () => {
  it('senza filtri mostra tutto, dal più recente', () => {
    assert.deepEqual(ids(filterLedger(txs, NO_FILTERS, 'date', 'desc')), ['c', 'a', 'b', 'd']);
  });

  it('filtra per categoria, canale e tipo', () => {
    assert.deepEqual(ids(filterLedger(txs, { ...NO_FILTERS, category: 'Staff' }, 'date', 'desc')), ['b']);
    assert.deepEqual(ids(filterLedger(txs, { ...NO_FILTERS, method: 'Paypal' }, 'date', 'desc')), ['c']);
    assert.deepEqual(ids(filterLedger(txs, { ...NO_FILTERS, type: 'EXPENSE' }, 'date', 'desc')), ['b', 'd']);
    assert.deepEqual(ids(filterLedger(txs, { ...NO_FILTERS, type: 'INCOME' }, 'date', 'desc')), ['c', 'a']);
  });

  it('la ricerca guarda causale, categoria, canale, data e socio, senza badare alle maiuscole', () => {
    const find = (search: string) => ids(filterLedger(txs, { ...NO_FILTERS, search }, 'date', 'desc'));
    assert.deepEqual(find('VOLANTINI'), ['d']);
    assert.deepEqual(find('anna'), ['a']);
    assert.deepEqual(find('contanti'), ['b']);
    assert.deepEqual(find('2027-06'), ['c']);
    assert.deepEqual(find('tessere'), ['c']);
  });

  it('conta i filtri dietro "Filtri" e sa quando qualcosa è filtrato', () => {
    assert.equal(activeFilterCount(NO_FILTERS), 0);
    assert.equal(isFiltered(NO_FILTERS), false);
    assert.equal(activeFilterCount({ ...NO_FILTERS, search: 'anna' }), 0);
    assert.equal(isFiltered({ ...NO_FILTERS, search: 'anna' }), true);
    assert.equal(isFiltered({ ...NO_FILTERS, search: '   ' }), false);
    assert.equal(activeFilterCount({ search: '', category: 'Staff', method: 'POS', type: 'INCOME' }), 3);
  });
});

describe('ordinamento', () => {
  it('una colonna nuova: testo dalla A, date e importi dal più alto', () => {
    const current = { field: 'date', dir: 'desc' } as const;
    assert.deepEqual(nextSort('description', current), { field: 'description', dir: 'asc' });
    assert.deepEqual(nextSort('category', current), { field: 'category', dir: 'asc' });
    assert.deepEqual(nextSort('method', current), { field: 'method', dir: 'asc' });
    assert.deepEqual(nextSort('income', current), { field: 'income', dir: 'desc' });
    assert.deepEqual(nextSort('expense', { field: 'description', dir: 'asc' }), { field: 'expense', dir: 'desc' });
    assert.deepEqual(nextSort('date', { field: 'income', dir: 'desc' }), { field: 'date', dir: 'desc' });
  });

  it('la stessa colonna inverte il verso', () => {
    assert.deepEqual(nextSort('date', { field: 'date', dir: 'desc' }), { field: 'date', dir: 'asc' });
    assert.deepEqual(nextSort('description', { field: 'description', dir: 'asc' }), {
      field: 'description',
      dir: 'desc',
    });
  });

  it('le 16 scelte di oggi, nello stesso ordine, con nomi leggibili', () => {
    assert.deepEqual(
      SORT_OPTIONS.map((o) => o.value),
      [
        'date:desc',
        'date:asc',
        'category:asc',
        'category:desc',
        'description:asc',
        'description:desc',
        'method:asc',
        'method:desc',
        'type:asc',
        'type:desc',
        'amount:desc',
        'amount:asc',
        'income:desc',
        'income:asc',
        'expense:desc',
        'expense:asc',
      ],
    );
    assert.equal(new Set(SORT_OPTIONS.map((o) => o.label)).size, 16);
    for (const o of SORT_OPTIONS) assert.doesNotMatch(o.label, /A→Z|Z→A|^Ordina:/);
  });

  it('ordina per importo dal più alto', () => {
    assert.deepEqual(ids(filterLedger(txs, NO_FILTERS, 'amount', 'desc')), ['a', 'b', 'd', 'c']);
  });
});

describe('totali e date', () => {
  it('somma entrate e uscite dei movimenti mostrati', () => {
    assert.deepEqual(ledgerTotals(txs), { income: 135, expense: 120.5, balance: 14.5 });
    assert.deepEqual(ledgerTotals([]), { income: 0, expense: 0, balance: 0 });
  });

  it('date leggibili', () => {
    assert.equal(formatTxDate('2027-05-15'), '15/05/2027');
    assert.equal(formatTxDate('15/05/2027'), '15/05/2027');
    assert.equal(formatTxDate(''), '');
  });
});
