import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { IssuedReceipt } from '../types';
import {
  buildPaperReceipts,
  paperEntriesFromRows,
  paperNumberConflicts,
  parseReceiptNumbers,
  type PaperReceiptEntry,
} from './paperReceipts';

const receipt = (progressive: number, year = 2027, over: Partial<IssuedReceipt> = {}): IssuedReceipt => ({
  id: `r${year}-${progressive}`,
  year,
  progressive,
  number: `${progressive}/${year}`,
  issueDate: `${year}-03-01`,
  status: 'emessa',
  payerName: 'Rossi',
  description: 'Quota',
  amount: 10,
  paymentMethod: 'Contanti',
  ...over,
});

const entry = (progressive: number, over: Partial<PaperReceiptEntry> = {}): PaperReceiptEntry => ({
  progressive,
  year: 2027,
  issueDate: '',
  payerName: '',
  payerFiscalCode: '',
  description: '',
  amount: 0,
  paymentMethod: 'Contanti',
  ...over,
});

let seq = 0;
const makeId = (prefix: string) => `${prefix}-${++seq}`;

describe('parseReceiptNumbers', () => {
  it('legge numeri singoli e intervalli, senza doppioni, in ordine', () => {
    assert.deepEqual(parseReceiptNumbers('3-5, 1; 4 8').numbers, [1, 3, 4, 5, 8]);
    assert.deepEqual(parseReceiptNumbers(' 12 ').numbers, [12]);
    assert.deepEqual(parseReceiptNumbers('7 - 9').numbers, [7, 8, 9]);
  });

  it('vuoto, testo non valido, intervallo al contrario e troppi numeri sono errori', () => {
    assert.equal(parseReceiptNumbers('  ').error, 'empty');
    assert.equal(parseReceiptNumbers('1, due').error, 'invalid');
    assert.equal(parseReceiptNumbers('9-3').error, 'invalid');
    assert.equal(parseReceiptNumbers('0').error, 'invalid');
    assert.equal(parseReceiptNumbers('1-501').error, 'tooMany');
    assert.equal(parseReceiptNumbers('1-500').numbers.length, 500);
  });
});

describe('paperNumberConflicts', () => {
  it('segnala i numeri già nel registro (anche annullati) solo nello stesso anno', () => {
    const existing = [receipt(2), receipt(5, 2027, { status: 'annullata' }), receipt(3, 2026)];
    assert.deepEqual(paperNumberConflicts([entry(1), entry(2), entry(3), entry(5)], existing), [
      { progressive: 2, year: 2027 },
      { progressive: 5, year: 2027 },
    ]);
  });
});

describe('buildPaperReceipts', () => {
  it('stessa numerazione del registro, segno «su carta», campi non noti vuoti; il prossimo numero continua dal più alto', () => {
    const { receipts, transactions, withoutCash } = buildPaperReceipts([entry(1), entry(2)], {
      numberFormat: '{n3}/{anno}',
      addToCash: false,
      makeId,
      now: '2027-04-01T10:00:00.000Z',
    });
    assert.equal(transactions.length, 0);
    assert.equal(withoutCash, 0);
    assert.deepEqual(
      receipts.map((r) => [r.number, r.progressive, r.year, r.paper, r.status, r.issueDate, r.payerName, r.amount]),
      [
        ['001/2027', 1, 2027, true, 'emessa', '', '', 0],
        ['002/2027', 2, 2027, true, 'emessa', '', '', 0],
      ],
    );
    assert.equal(receipts[0].manualNumber, true);
    assert.equal(receipts[0].createdAt, '2027-04-01T10:00:00.000Z');
  });

  it("con «Registra anche l'entrata in Cassa»: un movimento collegato per ogni ricevuta con importo e data", () => {
    const { receipts, transactions, withoutCash } = buildPaperReceipts(
      [
        entry(7, { amount: 25, issueDate: '2027-03-10', payerName: 'Bianchi', description: 'Quota corso' }),
        entry(8, { amount: 25 }),
        entry(9, { issueDate: '2027-03-11', paymentMethod: 'Paypal', amount: 12.5 }),
      ],
      { numberFormat: '{n}/{anno}', addToCash: true, makeId, now: '2027-04-01T10:00:00.000Z' },
    );
    assert.equal(withoutCash, 1);
    assert.equal(transactions.length, 2);
    const [t7, t9] = transactions;
    assert.equal(t7.income, 25);
    assert.equal(t7.expense, null);
    assert.equal(t7.date, '2027-03-10');
    assert.equal(t7.method, 'Contanti');
    assert.equal(t7.category, 'Altro');
    assert.equal(t7.description, 'Ricevuta N° 7/2027 – Quota corso – Bianchi');
    assert.equal(t7.relatedMemberName, 'Bianchi');
    assert.equal(t7.receiptId, receipts[0].id);
    assert.equal(receipts[0].transactionId, t7.id);
    assert.equal(receipts[1].transactionId, undefined);
    assert.equal(t9.accountId, 'paypal');
    assert.equal(t9.description, 'Ricevuta N° 9/2027');
  });
});

describe('paperEntriesFromRows (Excel)', () => {
  const header = ['Numero', 'Data', 'Ricevuto da', 'Codice fiscale', 'Causale', 'Importo', 'Metodo'];

  it("legge le colonne per nome, anche in ordine diverso e con righe prima dell'intestazione", () => {
    const rows = [
      ['Ricevute 2027'],
      ['Importo', 'N°', 'Nome', 'Data'],
      ['30', '12/2027', 'Verdi Anna', '15/05/2027'],
      ['', '13', '', ''],
    ];
    const { entries, errors } = paperEntriesFromRows(rows, { defaultYear: 2026, receipts: [] });
    assert.deepEqual(errors, []);
    assert.deepEqual(
      entries.map(({ row, entry: e }) => [
        row,
        e.progressive,
        e.year,
        e.issueDate,
        e.payerName,
        e.amount,
        e.paymentMethod,
      ]),
      [
        [3, 12, 2027, '2027-05-15', 'Verdi Anna', 30, 'Contanti'],
        [4, 13, 2026, '', '', 0, 'Contanti'],
      ],
    );
  });

  it('righe con problemi: numero mancante o già usato, data, importo o metodo non validi, numero ripetuto nel file', () => {
    const rows = [
      header,
      ['', '01/03/2027', 'A', '', '', '', ''],
      ['2', '01/03/2027', '', '', '', '', ''],
      ['3', '31/02/2027', '', '', '', '', ''],
      ['4', '', '', '', '', 'dieci', ''],
      ['5', '', '', '', '', '', 'Assegno'],
      ['6', '2027-03-02', 'B', 'BNCLRA80A01H501X', 'Quota', '1.234,50', 'bonifico'],
      ['6', '', '', '', '', '', ''],
    ];
    const { entries, errors } = paperEntriesFromRows(rows, { defaultYear: 2027, receipts: [receipt(2)] });
    assert.deepEqual(
      errors.map((e) => [e.row, e.reason]),
      [
        [2, 'number'],
        [3, 'used'],
        [4, 'date'],
        [5, 'amount'],
        [6, 'method'],
        [8, 'repeated'],
      ],
    );
    assert.equal(entries.length, 1);
    assert.deepEqual(entries[0].entry, {
      progressive: 6,
      year: 2027,
      issueDate: '2027-03-02',
      payerName: 'B',
      payerFiscalCode: 'BNCLRA80A01H501X',
      description: 'Quota',
      amount: 1234.5,
      paymentMethod: 'Bonifico',
    });
  });

  it('senza una riga con la colonna del numero il file non si legge', () => {
    assert.equal(
      paperEntriesFromRows(
        [
          ['Nome', 'Importo'],
          ['A', '3'],
        ],
        { defaultYear: 2027, receipts: [] },
      ).noHeader,
      true,
    );
  });
});
