import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { ArchivedFiscalYear, CashTransaction, Member } from '../types';
import { createDefaultAppState } from '../utils/storage';
import {
  RETENTION_OPTIONS,
  archiveRows,
  lightenArchive,
  validateTargetYear,
  yearClosingSummary,
} from './yearArchivePage';

// Pacchetto D-5 — Impostazioni › Anno e archivio (redesign 2b-13c, IMP-04…09).

describe('validateTargetYear', () => {
  it('accetta un anno intero dopo quello in corso, fino a dieci anni avanti', () => {
    assert.equal(validateTargetYear('2028', 2027), null);
    assert.equal(validateTargetYear(' 2037 ', 2027), null);
  });
  it('rifiuta vuoto, testo e decimali', () => {
    assert.equal(validateTargetYear('', 2027), 'settings.year.close.targetRequired');
    assert.equal(validateTargetYear('duemila', 2027), 'settings.year.close.targetInvalid');
    assert.equal(validateTargetYear('2028.5', 2027), 'settings.year.close.targetInvalid');
  });
  it('rifiuta lo stesso anno o uno precedente, e uno troppo lontano', () => {
    assert.equal(validateTargetYear('2027', 2027), 'settings.year.close.targetTooLow');
    assert.equal(validateTargetYear('2020', 2027), 'settings.year.close.targetTooLow');
    assert.equal(validateTargetYear('2038', 2027), 'settings.year.close.targetTooHigh');
  });
});

const member = (id: string, over: Partial<Member> = {}): Member =>
  ({ id, childName: 'Socio ' + id, cardValidityType: 'solare', expiryDate: '31/12/2027', ...over }) as Member;
const tx = (over: Partial<CashTransaction>): CashTransaction =>
  ({ id: 'x', date: '2027-03-01', category: 'Quote', description: '', method: 'Bonifico', ...over }) as CashTransaction;

describe('yearClosingSummary', () => {
  it('riporta movimenti, saldo da riportare e cosa succede ai soci', () => {
    const state = createDefaultAppState(2027);
    state.initialFund = 0;
    state.initialFundBank = 0;
    state.initialFundCash = 0;
    state.transactions = [
      tx({ id: 't1', income: 100, method: 'Bonifico' }),
      tx({ id: 't2', expense: 30, method: 'Contanti' }),
    ];
    state.members = [
      member('a'),
      member('b', { cardValidityType: 'tessera_365', expiryDate: '10/09/2028' }),
      member('c', { cardValidityType: 'tessera_365', expiryDate: '10/09/2027' }),
    ];
    const s = yearClosingSummary(state, 2028);
    assert.equal(s.year, 2027);
    assert.equal(s.target, 2028);
    assert.equal(s.transactions, 2);
    assert.equal(s.total, 70);
    assert.equal(s.bank, 100);
    assert.equal(s.cash, -30);
    assert.equal(s.membersRetained, 3);
    assert.equal(s.cardsExpiring, 2);
    assert.equal(s.tessera365Valid, 1);
  });
});

const archive = (year: number, over: Partial<ArchivedFiscalYear> = {}): ArchivedFiscalYear =>
  ({
    id: 'arch-' + year,
    year,
    archivedAt: `${year + 1}-01-02`,
    summary: {
      initialFund: 0,
      totalIncome: 500,
      totalExpense: 200,
      netBalance: 300,
      finalTotalBalance: 300,
      finalBankBalance: 300,
      finalCashBalance: 0,
      membersCount: 40,
      eventsCount: 3,
      bookingsCount: 12,
    },
    transactions: [tx({ id: 'a' }), tx({ id: 'b' })],
    events: [{ id: 'e' }],
    bookings: [],
    gadgetOrders: [],
    membersSnapshot: [member('m1')],
    ...over,
  }) as ArchivedFiscalYear;

describe('archiveRows', () => {
  it('mostra prima l’anno più recente, con la data 02/01/2027', () => {
    const rows = archiveRows([archive(2025), archive(2026)]);
    assert.deepEqual(
      rows.map((r) => r.year),
      [2026, 2025],
    );
    assert.equal(rows[0].archivedAt, '02/01/2027');
  });

  it('archivio completo: conta movimenti, soci ed eventi salvati', () => {
    const [row] = archiveRows([archive(2026, { driveFileId: 'f1' })]);
    assert.deepEqual(
      {
        transactions: row.transactions,
        members: row.members,
        events: row.events,
        onDrive: row.onDrive,
        light: row.light,
      },
      { transactions: 2, members: 1, events: 1, onDrive: true, light: false },
    );
  });

  it('archivio leggero: usa i numeri del riepilogo e non conta i movimenti', () => {
    const [row] = archiveRows([archive(2026, lightenArchive(archive(2026, { driveFileId: 'f1' })))]);
    assert.deepEqual(
      { transactions: row.transactions, members: row.members, events: row.events, light: row.light },
      { transactions: null, members: 40, events: 3, light: true },
    );
  });
});

describe('lightenArchive', () => {
  it('toglie i dettagli dal database ma tiene riepilogo e file su Drive', () => {
    const light = lightenArchive(archive(2026, { driveFileId: 'f1', driveWebViewLink: 'https://drive/f1' }));
    assert.equal(light.isLightSummaryOnly, true);
    assert.deepEqual(
      [light.transactions, light.membersSnapshot, light.events, light.bookings, light.gadgetOrders],
      [[], [], [], [], []],
    );
    assert.equal(light.driveFileId, 'f1');
    assert.equal(light.summary.finalTotalBalance, 300);
  });
});

describe('RETENTION_OPTIONS', () => {
  it('offre le stesse scelte di prima: 0 (a mano), 1, 2, 3, 5 anni', () => {
    assert.deepEqual(RETENTION_OPTIONS, [0, 1, 2, 3, 5]);
  });
});
