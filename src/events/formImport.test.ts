import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createDefaultAppState } from '../utils/storage';
import type { AppState, EventItem, Member } from '../types';
import {
  formBookingId,
  formImportTargets,
  keepFormResponseIds,
  importFormResponses,
  parseFormResponse,
  runFormImport,
  type FormResponseRow,
} from './formImport';

const EVENT: EventItem = {
  ...(createDefaultAppState(2027).events[0] as EventItem),
  id: 'ev1',
  name: 'Campo Form',
  date: '2099-07-01',
  endDate: '2099-07-05',
  status: 'aperto',
  memberPrice: 200,
  googleFormId: 'form1',
};

const MEMBER = {
  ...(createDefaultAppState(2027).members[0] as Member),
  id: 'm1',
  childName: 'Mario Rossi',
  childFiscalCode: 'RSSMRA15A01F023X',
  parentName: 'Anna Rossi',
  isPaid: true,
} as Member;

function state(overrides: Partial<AppState> = {}): AppState {
  const s = createDefaultAppState(2027);
  return { ...s, events: [EVENT], bookings: [], members: [MEMBER], ...overrides };
}

const row = (id: string, name: string, extra: Record<string, string> = {}): FormResponseRow => ({
  _responseId: id,
  _submittedAt: '2026-12-14T10:00:00Z',
  'Nome e cognome bimbo': name,
  'Email genitore': 'g@example.org',
  ...extra,
});

describe('parseFormResponse', () => {
  it('legge nome, genitore, contatti e mette le altre risposte nelle note', () => {
    const p = parseFormResponse({
      _responseId: 'r1',
      'Nome e cognome bimbo': ' Lia Bianchi ',
      'Nome genitore': 'Paolo Bianchi',
      'Email genitore': 'p@example.org',
      Telefono: '333 1',
      Allergie: 'Arachidi',
      Altro: 'no',
    });
    assert.equal(p.childName, 'Lia Bianchi');
    assert.equal(p.parentName, 'Paolo Bianchi');
    assert.equal(p.parentEmail, 'p@example.org');
    assert.equal(p.parentPhone, '333 1');
    assert.equal(p.notes, 'Allergie: Arachidi');
  });
});

describe('formBookingId', () => {
  it('è sempre lo stesso per la stessa risposta e usa solo caratteri sicuri', () => {
    assert.equal(formBookingId('ev1', 'ACYDBN/x+1'), 'bk-form-ev1-ACYDBN_x_1');
    assert.equal(formBookingId('ev1', 'ACYDBN/x+1'), formBookingId('ev1', 'ACYDBN/x+1'));
  });
});

describe('importFormResponses', () => {
  it('una persona nuova diventa un iscritto con id fisso e la risposta è ricordata', () => {
    const r = importFormResponses(state(), 'ev1', [row('r1', 'Lia Bianchi')]);
    assert.equal(r.added.length, 1);
    const bk = r.state.bookings[0];
    assert.equal(bk.id, formBookingId('ev1', 'r1'));
    assert.equal(bk.childName, 'Lia Bianchi');
    assert.equal(bk.eventId, 'ev1');
    assert.equal(bk.confirmed, true);
    assert.equal(bk.confirmationEmailSent, false);
    assert.equal(bk.paymentMethod, 'Bonifico');
    assert.equal(bk.totalPrice, 200);
    assert.equal(bk.depositAmount, 100);
    assert.equal(bk.balanceAmount, 100);
    assert.deepEqual(r.state.events[0].formResponseIds, ['r1']);
  });

  it('una seconda lettura delle stesse risposte non cambia nulla (stesso stato)', () => {
    const first = importFormResponses(state(), 'ev1', [row('r1', 'Lia Bianchi')]);
    const second = importFormResponses(first.state, 'ev1', [row('r1', 'Lia Bianchi')]);
    assert.equal(second.state, first.state);
    assert.equal(second.added.length, 0);
  });

  it('chi è stato ritirato non torna alla lettura successiva', () => {
    const first = importFormResponses(state(), 'ev1', [row('r1', 'Lia Bianchi')]);
    const withdrawn = { ...first.state, bookings: [] };
    const again = importFormResponses(withdrawn, 'ev1', [row('r1', 'Lia Bianchi')]);
    assert.equal(again.state, withdrawn);
    assert.equal(again.state.bookings.length, 0);
  });

  it('chi è già iscritto a mano con lo stesso nome non viene aggiunto, ma la risposta è ricordata', () => {
    const s = state({
      bookings: [
        { ...importFormResponses(state(), 'ev1', [row('x', 'Lia Bianchi')]).state.bookings[0], id: 'bk-hand' },
      ],
    });
    const r = importFormResponses(s, 'ev1', [row('r2', '  lia   BIANCHI ')]);
    assert.equal(r.added.length, 0);
    assert.equal(r.state.bookings.length, 1);
    assert.deepEqual(r.state.events[0].formResponseIds, ['r2']);
  });

  it('il socio riconosciuto dal codice fiscale è collegato', () => {
    const r = importFormResponses(state(), 'ev1', [
      row('r3', 'Mario R.', { 'Codice fiscale bimbo': 'rssmra15a01f023x' }),
    ]);
    assert.equal(r.added[0].memberId, 'm1');
    assert.equal(r.added[0].annualCardValid, true);
  });

  it('due risposte della stessa persona nello stesso modulo: un solo iscritto', () => {
    const r = importFormResponses(state(), 'ev1', [row('r1', 'Lia Bianchi'), row('r2', 'Lia Bianchi')]);
    assert.equal(r.added.length, 1);
    assert.deepEqual(r.state.events[0].formResponseIds, ['r1', 'r2']);
  });

  it('evento annullato o inesistente: nessun cambiamento', () => {
    const s = state({ events: [{ ...EVENT, status: 'annullato' }] });
    assert.equal(importFormResponses(s, 'ev1', [row('r1', 'Lia')]).state, s);
    assert.equal(importFormResponses(s, 'nope', [row('r1', 'Lia')]).state, s);
  });

  it('omonimi: iscritto senza socio collegato e segnalato', () => {
    const twin = { ...MEMBER, id: 'm2', childFiscalCode: '' };
    const s = state({ members: [{ ...MEMBER, childFiscalCode: '' }, twin] });
    const r = importFormResponses(s, 'ev1', [row('r1', 'Mario Rossi')]);
    assert.equal(r.added.length, 1);
    assert.equal(r.added[0].memberId, undefined);
    assert.equal(r.ambiguous.length, 1);
    assert.equal(r.ambiguous[0].bookingId, r.added[0].id);
  });
});

describe('formImportTargets', () => {
  it('solo eventi con modulo, non annullati e non conclusi', () => {
    const today = new Date(2027, 0, 10);
    const events: EventItem[] = [
      EVENT,
      { ...EVENT, id: 'nf', googleFormId: undefined },
      { ...EVENT, id: 'ann', status: 'annullato' },
      { ...EVENT, id: 'old', date: '2026-07-01', endDate: '2026-07-05' },
      { ...EVENT, id: 'conc', status: 'concluso' },
    ];
    assert.deepEqual(
      formImportTargets(events, today).map((e) => e.id),
      ['ev1'],
    );
  });
});

describe('runFormImport', () => {
  it('si ferma alla prima sessione Google scaduta', async () => {
    const calls: string[] = [];
    const out = await runFormImport(
      [EVENT, { ...EVENT, id: 'ev2', googleFormId: 'form2' }],
      async (formId) => {
        calls.push(formId);
        throw new Error('AUTH_REQUIRED');
      },
      () => 1,
    );
    assert.deepEqual(calls, ['form1']);
    assert.deepEqual(out, []);
  });

  it('un errore su un evento non ferma gli altri', async () => {
    const out = await runFormImport(
      [EVENT, { ...EVENT, id: 'ev2', googleFormId: 'form2' }],
      async (formId) => {
        if (formId === 'form1') throw new Error('Modulo non trovato');
        return [row('r1', 'Lia')];
      },
      (eventId, rows) => (eventId === 'ev2' ? rows.length : 0),
    );
    assert.deepEqual(out, [{ eventId: 'ev2', added: 1 }]);
  });
});

describe('keepFormResponseIds', () => {
  it("una modifica dell'evento fatta su una copia vecchia non perde le risposte già lette", () => {
    const saved = { ...EVENT, formResponseIds: ['r1', 'r2'] };
    const edited = { ...EVENT, name: 'Campo Form 2', formResponseIds: ['r1'] };
    assert.deepEqual(keepFormResponseIds(saved, edited).formResponseIds, ['r1', 'r2']);
    assert.equal(keepFormResponseIds(saved, edited).name, 'Campo Form 2');
  });

  it("senza risposte lette lascia l'evento com'è", () => {
    const edited = { ...EVENT, name: 'X' };
    assert.equal(keepFormResponseIds(EVENT, edited), edited);
  });
});
