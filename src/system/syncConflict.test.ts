import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { AppState } from '../types';
import { conflictRisk, isOverwriteConfirmed, versionSummary } from './syncConflict';

const state = (over: Partial<AppState>): AppState =>
  ({
    members: [],
    transactions: [],
    bookings: [],
    events: [],
    staff: [],
    roles: [],
    gadgetOrders: [],
    archivedYears: [],
    receipts: [],
    ...over,
  }) as unknown as AppState;
const items = (n: number) => Array.from({ length: n }, (_, i) => ({ id: String(i) }));

describe('conflictRisk', () => {
  it('copia locale più vecchia: rischiosa', () => {
    const r = conflictRisk(state({ updatedAt: '2027-01-01T10:00:00Z' }), state({ updatedAt: '2027-02-01T10:00:00Z' }));
    assert.deepEqual([r.older, r.smaller, r.risky], [true, false, true]);
  });
  it('copia locale con meno dati: rischiosa, con i conteggi', () => {
    const r = conflictRisk(
      state({ members: items(2) as never, updatedAt: '2027-03-01T10:00:00Z' }),
      state({ members: items(5) as never, updatedAt: '2027-02-01T10:00:00Z' }),
    );
    assert.deepEqual([r.older, r.smaller, r.localRecords, r.remoteRecords, r.risky], [false, true, 2, 5, true]);
  });
  it('senza versione su Drive non è mai rischiosa', () => {
    assert.equal(conflictRisk(state({}), null).risky, false);
  });
});

describe('isOverwriteConfirmed', () => {
  it('SOVRASCRIVI senza badare a maiuscole e spazi', () => {
    assert.equal(isOverwriteConfirmed(' sovrascrivi '), true);
    assert.equal(isOverwriteConfirmed('SOVRASCRIV'), false);
  });
});

describe('versionSummary', () => {
  it('conteggi, data «15/05/2027 alle …» e autore', () => {
    const s = versionSummary(
      state({
        members: items(3) as never,
        events: items(1) as never,
        updatedAt: '2027-05-15T10:30:00',
        updatedBy: 'a@b.it',
      }),
      'locale',
    );
    assert.equal(s.members, 3);
    assert.equal(s.events, 1);
    assert.equal(s.savedAt, '15/05/2027 alle 10:30');
    assert.equal(s.author, 'a@b.it');
  });
  it('senza autore usa quello indicato', () => {
    assert.equal(versionSummary(state({}), 'Google Drive').author, 'Google Drive');
    assert.equal(versionSummary(state({}), 'Google Drive').savedAt, '');
  });
});
