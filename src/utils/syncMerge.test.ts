// Patch S-1: unione automatica delle modifiche di due dispositivi (al posto del popup "versione diversa da Drive").
// SE UN TEST FALLISCE: due persone che lavorano insieme potrebbero perdere modifiche. Correggi la modifica, non il test.
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { AppState, IssuedReceipt, Member } from '../types';
import { resetToEmpty2027 } from './storage';
import { duplicateReceiptNumbers, mergeAppStates, sameData, syncNoticeText } from './syncMerge';

const mem = (id: string, over: Partial<Member> = {}): Member =>
  ({ id, childName: `Socio ${id}`, parentPhone: '111', isPaid: false, ...over }) as unknown as Member;

// Un solo stato vuoto: ogni nuovo stato vuoto ha un identificativo dell'associazione casuale.
const EMPTY = resetToEmpty2027(null, 2027);

function state(members: Member[], over: Partial<AppState> = {}, updatedAt = '2027-01-01T10:00:00.000Z'): AppState {
  return { ...EMPTY, members, updatedAt, ...over };
}

const OLD = '2027-01-01T10:00:00.000Z';
const NEWER = '2027-01-01T11:00:00.000Z';
const NEWEST = '2027-01-01T12:00:00.000Z';

describe('mergeAppStates', () => {
  it('aggiunte dai due lati restano tutte', () => {
    const base = state([mem('a')]);
    const local = state([mem('a'), mem('l')], {}, NEWER);
    const remote = state([mem('a'), mem('r')], {}, NEWEST);
    const { state: out, overlaps } = mergeAppStates(base, local, remote);
    assert.deepEqual(
      out.members.map((m) => m.id),
      ['a', 'r', 'l'],
    );
    assert.deepEqual(overlaps, []);
  });

  it("una modifica fatta da un lato solo vince sempre, anche se l'altro lato è più recente", () => {
    const base = state([mem('a')]);
    const local = state([mem('a', { parentPhone: '222' })], {}, NEWER);
    const remote = state([mem('a')], { initialFund: 50 }, NEWEST);
    const { state: out, overlaps } = mergeAppStates(base, local, remote);
    assert.equal(out.members[0].parentPhone, '222');
    assert.equal(out.initialFund, 50);
    assert.deepEqual(overlaps, []);
  });

  it('campi diversi dello stesso socio cambiati dai due lati: restano entrambi', () => {
    const base = state([mem('a')]);
    const local = state([mem('a', { parentPhone: '222' })], {}, NEWER);
    const remote = state([mem('a', { isPaid: true })], {}, NEWEST);
    const { state: out, overlaps } = mergeAppStates(base, local, remote);
    assert.equal(out.members[0].parentPhone, '222');
    assert.equal(out.members[0].isPaid, true);
    assert.deepEqual(overlaps, []);
  });

  it('stesso dato cambiato dai due lati: vince il più recente e viene segnalato', () => {
    const base = state([mem('a', { childName: 'Anna Rossi' })]);
    const local = state([mem('a', { childName: 'Anna Rossi', parentPhone: '222' })], {}, NEWEST);
    const remote = state([mem('a', { childName: 'Anna Rossi', parentPhone: '333' })], {}, NEWER);
    const res = mergeAppStates(base, local, remote);
    assert.equal(res.state.members[0].parentPhone, '222');
    assert.deepEqual(res.overlaps, [
      { collection: 'members', id: 'a', label: 'Anna Rossi', field: 'parentPhone', kept: 'local' },
    ]);
    const res2 = mergeAppStates(base, { ...local, updatedAt: OLD }, remote);
    assert.equal(res2.state.members[0].parentPhone, '333');
    assert.equal(res2.overlaps[0].kept, 'remote');
  });

  it("cancellato da un lato e non toccato dall'altro: sparisce", () => {
    const base = state([mem('a'), mem('b')]);
    const local = state([mem('a')], {}, NEWER);
    const remote = state([mem('a'), mem('b')], {}, NEWEST);
    const res = mergeAppStates(base, local, remote);
    assert.deepEqual(
      res.state.members.map((m) => m.id),
      ['a'],
    );
    assert.equal(res.removedFromRemote, 1);
    const res2 = mergeAppStates(base, remote, local);
    assert.deepEqual(
      res2.state.members.map((m) => m.id),
      ['a'],
    );
    assert.equal(res2.removedFromRemote, 0);
  });

  it("cancellato da un lato e modificato dall'altro: resta, ed è segnalato", () => {
    const base = state([mem('a'), mem('b', { childName: 'Bruno' })]);
    const local = state([mem('a'), mem('b', { childName: 'Bruno', parentPhone: '999' })], {}, NEWER);
    const remote = state([mem('a')], {}, NEWEST);
    const res = mergeAppStates(base, local, remote);
    assert.deepEqual(
      res.state.members.map((m) => [m.id, m.parentPhone]),
      [
        ['a', '111'],
        ['b', '999'],
      ],
    );
    assert.deepEqual(res.keptDespiteDeletion, [
      { collection: 'members', id: 'b', label: 'Bruno', deletedBy: 'remote' },
    ]);
    const res2 = mergeAppStates(base, remote, local);
    assert.deepEqual(res2.keptDespiteDeletion, [
      { collection: 'members', id: 'b', label: 'Bruno', deletedBy: 'local' },
    ]);
  });

  it('cancellato dai due lati: sparisce senza avvisi', () => {
    const base = state([mem('a'), mem('b')]);
    const res = mergeAppStates(base, state([mem('a')], {}, NEWER), state([mem('a')], {}, NEWEST));
    assert.deepEqual(
      res.state.members.map((m) => m.id),
      ['a'],
    );
    assert.deepEqual(res.keptDespiteDeletion, []);
    assert.equal(res.removedFromRemote, 0);
  });

  it('elenchi dentro un elemento (storico tessere) si uniscono per id', () => {
    const h = (id: string) => ({ id, cardNumber: id }) as any;
    const base = state([mem('a', { cardHistory: [h('h1')] })]);
    const local = state([mem('a', { cardHistory: [h('h1'), h('h2')] })], {}, NEWER);
    const remote = state([mem('a', { cardHistory: [h('h1'), h('h3')] })], {}, NEWEST);
    const res = mergeAppStates(base, local, remote);
    assert.deepEqual(
      res.state.members[0].cardHistory?.map((x) => x.id),
      ['h1', 'h3', 'h2'],
    );
    assert.deepEqual(res.overlaps, []);
  });

  it("elenchi di testi come insiemi: un'aggiunta e una rimozione dai due lati restano", () => {
    const p = (ids: string[]) => ({ ...EMPTY.profile, completedDeadlineIds: ids });
    const base = state([], { profile: p(['x', 'y']) });
    const local = state([], { profile: p(['x', 'y', 'z']) }, NEWER);
    const remote = state([], { profile: p(['x']) }, NEWEST);
    const res = mergeAppStates(base, local, remote);
    assert.deepEqual(res.state.profile.completedDeadlineIds, ['x', 'z']);
  });

  it("i dati dell'associazione si uniscono campo per campo", () => {
    const p = EMPTY.profile;
    const base = state([], { profile: { ...p, name: 'ASD', email: 'a@b.it' } });
    const local = state([], { profile: { ...p, name: 'ASD Nuova', email: 'a@b.it' } }, NEWER);
    const remote = state([], { profile: { ...p, name: 'ASD', email: 'c@d.it' } }, NEWEST);
    const res = mergeAppStates(base, local, remote);
    assert.equal(res.state.profile.name, 'ASD Nuova');
    assert.equal(res.state.profile.email, 'c@d.it');
  });

  it("un elemento aggiunto dall'altro dispositivo va vicino al suo vicino", () => {
    const base = state([mem('a'), mem('b'), mem('c')]);
    const local = state([mem('x'), mem('a'), mem('b'), mem('c')], {}, NEWER);
    const remote = state([mem('a'), mem('r'), mem('b'), mem('c')], {}, NEWEST);
    const res = mergeAppStates(base, local, remote);
    assert.deepEqual(
      res.state.members.map((m) => m.id),
      ['x', 'a', 'r', 'b', 'c'],
    );
  });
});

describe('duplicateReceiptNumbers', () => {
  const r = (id: string, number: string, status: 'emessa' | 'annullata' = 'emessa'): IssuedReceipt =>
    ({ id, number, year: 2027, status }) as unknown as IssuedReceipt;
  it('due ricevute emesse con lo stesso numero nello stesso anno; le annullate non contano', () => {
    assert.deepEqual(duplicateReceiptNumbers([r('1', '12/2027'), r('2', '12/2027'), r('3', '13/2027')]), [
      { number: '12/2027', year: 2027, ids: ['1', '2'] },
    ]);
    assert.deepEqual(duplicateReceiptNumbers([r('1', '12/2027'), r('2', '12/2027', 'annullata')]), []);
  });
});

describe('syncNoticeText', () => {
  it('senza sovrapposizioni: avviso semplice; con un dato in comune: nome e dato', () => {
    assert.equal(
      syncNoticeText({ overlaps: [], keptDespiteDeletion: [] }),
      'Unite le modifiche fatte da un altro dispositivo.',
    );
    assert.equal(
      syncNoticeText({
        overlaps: [{ collection: 'members', id: 'a', label: 'Anna Rossi', field: 'parentPhone', kept: 'local' }],
        keptDespiteDeletion: [],
      }),
      'Unite le modifiche fatte da un altro dispositivo. «Anna Rossi» (telefono) era cambiato anche lì: tenuta la modifica più recente; l’altra è nei backup su Drive.',
    );
    assert.equal(
      syncNoticeText({
        overlaps: [],
        keptDespiteDeletion: [{ collection: 'members', id: 'b', label: 'Bruno', deletedBy: 'remote' }],
      }),
      'Unite le modifiche fatte da un altro dispositivo. «Bruno» era stato eliminato da un altro dispositivo ma era stato modificato qui: l’ho tenuto.',
    );
    assert.equal(
      syncNoticeText({
        overlaps: [],
        keptDespiteDeletion: [{ collection: 'members', id: 'b', label: 'Bruno', deletedBy: 'local' }],
      }),
      'Unite le modifiche fatte da un altro dispositivo. «Bruno» era stato eliminato qui ma modificato da un altro dispositivo: l’ho tenuto.',
    );
    assert.match(
      syncNoticeText({
        overlaps: [
          { collection: 'members', id: 'a', label: 'Anna', field: 'parentPhone', kept: 'local' },
          { collection: 'members', id: 'b', label: 'Bruno', field: 'zzz', kept: 'remote' },
        ],
        keptDespiteDeletion: [],
      }),
      /2 dati erano cambiati anche lì: «Anna» \(telefono\), «Bruno» \(un dato\)/,
    );
  });
});

describe('sameData', () => {
  it('ignora versione, data e autore e l\'ordine delle chiavi; vede le differenze nei dati', () => {
    const a = state([mem('a')]);
    const { members, ...rest } = a;
    const reordered = { members, ...rest, version: 99, updatedAt: NEWEST, updatedBy: 'x' } as AppState;
    assert.equal(sameData(a, reordered), true);
    assert.equal(sameData(a, state([mem('a', { parentPhone: '9' })])), false);
  });
});
