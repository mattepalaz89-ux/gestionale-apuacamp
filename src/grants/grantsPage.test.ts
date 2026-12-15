import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { AppState, GrantDocument, GrantItem } from '../types';
import {
  addGrantDocument,
  deadlineInfo,
  emptyGrantForm,
  filterGrants,
  grantFormFor,
  grantFromForm,
  grantSummaryFileName,
  grantSummaryText,
  grantTotals,
  newGrantDocument,
  removeGrantDocument,
  restoreGrant,
  restoreGrantDocument,
  validateGrantForm,
} from './grantsPage';

const now = new Date(2027, 2, 1); // 01/03/2027
const doc = (id: string, over: Partial<GrantDocument> = {}): GrantDocument => ({
  id,
  name: `${id}.pdf`,
  category: 'bando_avviso',
  uploadedAt: '2027-02-01',
  ...over,
});
const grant = (over: Partial<GrantItem> = {}): GrantItem => ({
  id: 'g1',
  title: 'Sport e Natura',
  promoter: 'Regione Toscana',
  submissionDeadline: '2027-03-10',
  reportingDeadline: '2027-12-15',
  status: 'in_preparazione',
  requestedAmount: 5000,
  approvedAmount: 0,
  keyCharacteristics: 'Spese di attrezzatura',
  usefulContacts: 'Ufficio bandi 055 1234',
  portalUrl: 'https://bandi.example.org',
  documents: [doc('d1'), doc('d2')],
  notes: 'Serve il cofinanziamento',
  ...over,
});

describe('elenco dei bandi', () => {
  it('filtra per stato; «ALL» li mostra tutti', () => {
    const list = [grant(), grant({ id: 'g2', status: 'non_ammesso' })];
    assert.deepEqual(
      filterGrants(list, 'ALL').map((g) => g.id),
      ['g1', 'g2'],
    );
    assert.deepEqual(
      filterGrants(list, 'non_ammesso').map((g) => g.id),
      ['g2'],
    );
  });

  it('totali: bandi, attivi (non chiusi né respinti), richiesti, approvati, documenti', () => {
    const list = [
      grant(),
      grant({ id: 'g2', status: 'approvato_finanziato', requestedAmount: 3000, approvedAmount: 2500, documents: [] }),
      grant({
        id: 'g3',
        status: 'chiuso_rendicontato',
        requestedAmount: 1000,
        approvedAmount: 1000,
        documents: [doc('d3')],
      }),
      grant({ id: 'g4', status: 'non_ammesso', requestedAmount: 2000 }),
    ];
    assert.deepEqual(grantTotals(list), { count: 4, active: 2, requested: 11000, approved: 3500, documents: 5 });
  });

  it('scadenze: giorni mancanti, urgente la domanda entro 14 giorni e il rendiconto entro 20', () => {
    assert.deepEqual(deadlineInfo(grant(), now), {
      submission: { days: 9, urgent: true },
      reporting: { days: 289, urgent: false },
    });
    assert.deepEqual(deadlineInfo(grant({ submissionDeadline: '2027-02-01', reportingDeadline: '' }), now), {
      submission: { days: -28, urgent: false },
      reporting: null,
    });
  });
});

describe('modulo del bando', () => {
  it('nuovo: prossimo 31/05 e 15/12, 5000 richiesti, 0 approvati, in preparazione', () => {
    const f = emptyGrantForm(now);
    assert.equal(f.submissionDeadline, '2027-05-31');
    assert.equal(f.reportingDeadline, '2027-12-15');
    assert.equal(f.requestedAmount, '5000');
    assert.equal(f.approvedAmount, '0');
    assert.equal(f.status, 'in_preparazione');
    assert.equal(f.title, '');
  });

  it('errori: titolo, importi non numerici o negativi; la virgola va bene', () => {
    const f = { ...emptyGrantForm(now), title: ' ', requestedAmount: 'abc', approvedAmount: '-1' };
    assert.deepEqual(validateGrantForm(f), {
      title: 'grants.form.titleError',
      requestedAmount: 'grants.form.amountError',
      approvedAmount: 'grants.form.amountError',
    });
    assert.deepEqual(validateGrantForm({ ...f, title: 'X', requestedAmount: '1500,50', approvedAmount: '' }), {});
  });

  it('salva il nuovo: testi senza spazi, importi con la virgola, nessun documento', () => {
    const g = grantFromForm({
      ...emptyGrantForm(now),
      title: ' Bando ',
      promoter: ' Comune ',
      requestedAmount: '1500,50',
    });
    assert.equal(g.title, 'Bando');
    assert.equal(g.promoter, 'Comune');
    assert.equal(g.requestedAmount, 1500.5);
    assert.equal(g.approvedAmount, 0);
    assert.deepEqual(g.documents, []);
    assert.equal('id' in g, false);
  });

  it('modifica: tiene id e documenti', () => {
    const existing = grant();
    const g = grantFromForm({ ...grantFormFor(existing), status: 'presentato', approvedAmount: '4000' }, existing);
    assert.equal(g.id, 'g1');
    assert.equal(g.status, 'presentato');
    assert.equal(g.approvedAmount, 4000);
    assert.deepEqual(
      g.documents.map((d) => d.id),
      ['d1', 'd2'],
    );
    assert.equal(grantFormFor(existing).requestedAmount, '5000');
  });

  it('eliminato e rimesso con «Annulla»: torna al suo posto con i documenti, una volta sola', () => {
    const a = grant();
    const b = grant({ id: 'g2' });
    const state = { grants: [b] } as AppState;
    const back = restoreGrant(state, a, 0);
    assert.deepEqual(
      back.grants.map((g) => g.id),
      ['g1', 'g2'],
    );
    assert.equal(back.grants[0].documents.length, 2);
    assert.equal(restoreGrant(back, a, 0), back);
  });
});

describe('documenti del bando', () => {
  it("nuova voce: nome e note senza spazi, data di oggi, collegamento a Drive se c'è", () => {
    const d = newGrantDocument(
      { name: ' Avviso ', category: 'domanda_progetto', notes: ' v1 ' },
      '2027-03-01',
      () => 'gd1',
    );
    assert.deepEqual(d, {
      id: 'gd1',
      name: 'Avviso',
      category: 'domanda_progetto',
      uploadedAt: '2027-03-01',
      notes: 'v1',
    });
    const e = newGrantDocument({ name: 'f.pdf', category: 'altro', notes: '' }, '2027-03-01', () => 'gd2', {
      id: 'file9',
      url: 'https://drive.example/file9',
    });
    assert.equal(e.driveFileId, 'file9');
    assert.equal(e.driveFileUrl, 'https://drive.example/file9');
  });

  it('aggiunge in fondo, toglie e rimette al suo posto con «Annulla»', () => {
    const g = grant();
    const added = addGrantDocument(g, doc('d3'));
    assert.deepEqual(
      added.documents.map((d) => d.id),
      ['d1', 'd2', 'd3'],
    );
    const removed = removeGrantDocument(added, 'd2');
    assert.deepEqual(
      removed.documents.map((d) => d.id),
      ['d1', 'd3'],
    );
    const back = restoreGrantDocument(removed, doc('d2'), 1);
    assert.deepEqual(
      back.documents.map((d) => d.id),
      ['d1', 'd2', 'd3'],
    );
    assert.equal(restoreGrantDocument(back, doc('d2'), 1), back);
    assert.deepEqual(
      addGrantDocument({ ...g, documents: undefined as unknown as GrantDocument[] }, doc('x')).documents.length,
      1,
    );
  });

  it('scheda per Drive: dati del bando, date come 15/05/2027, documenti; nome del file', () => {
    const text = grantSummaryText(grant({ documents: [doc('d1', { driveFileUrl: 'https://drive.example/1' })] }));
    assert.match(text, /Titolo Bando: Sport e Natura/);
    assert.match(text, /Stato Pratica: IN PREPARAZIONE/);
    assert.match(text, /Scadenza Presentazione Domanda: 10\/03\/2027/);
    assert.match(text, /Scadenza Rendicontazione Finale: 15\/12\/2027/);
    assert.match(text, /Importo Richiesto: € 5000\.00/);
    assert.match(text, /1\. \[Avviso o testo del bando\] d1\.pdf \(01\/02\/2027\) -> https:\/\/drive\.example\/1/);
    assert.match(text, /NOTE OPERATIVE:\nServe il cofinanziamento/);
    assert.equal(grantSummaryFileName(grant({ title: 'Sport è Natura 2027' })), 'Scheda_Bando_Sport___Natura_2027.txt');
  });
});
