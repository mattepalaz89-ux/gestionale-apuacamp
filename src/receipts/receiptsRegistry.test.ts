import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { CashTransaction, IssuedReceipt } from '../types';
import {
  filterReceipts,
  incomeWithoutReceipt,
  numberingRulesFromForm,
  receiptYears,
  registryTotals,
} from './receiptsRegistry';

const rc = (over: Partial<IssuedReceipt>): IssuedReceipt => ({
  id: 'r',
  year: 2027,
  progressive: 1,
  number: '1/2027',
  issueDate: '2027-01-10',
  status: 'emessa',
  payerName: 'Anna Rossi',
  description: 'Quota campo',
  amount: 100,
  paymentMethod: 'Bonifico',
  ...over,
});

const tx = (over: Partial<CashTransaction>): CashTransaction => ({
  id: 't',
  date: '2027-03-01',
  category: 'Quote eventi' as CashTransaction['category'],
  income: 50,
  expense: null,
  method: 'Bonifico',
  description: 'Quota',
  ...over,
});

const RECEIPTS = [
  rc({ id: 'a', progressive: 1, number: '1/2027' }),
  rc({ id: 'b', progressive: 2, number: '2/2027', status: 'annullata', payerName: 'Niccolò Bianchi', amount: 40 }),
  rc({ id: 'c', progressive: 3, number: '3/2027', participantName: 'Lia Verdi', amount: 60 }),
  rc({ id: 'd', year: 2026, progressive: 7, number: '7/2026', issueDate: '2026-12-01', amount: 10 }),
];

describe('receiptYears', () => {
  it("anni presenti dal più recente, sempre con l'anno attivo", () => {
    assert.deepEqual(receiptYears(RECEIPTS, 2028), [2028, 2027, 2026]);
    assert.deepEqual(receiptYears([], 2027), [2027]);
  });
});

describe('filterReceipts', () => {
  const ALL = { year: 'ALL' as const, status: 'ALL' as const, query: '' };

  it('ordine: anno e numero dal più recente', () => {
    assert.deepEqual(
      filterReceipts(RECEIPTS, ALL).map((r) => r.id),
      ['c', 'b', 'a', 'd'],
    );
  });

  it('filtra per anno e per stato', () => {
    assert.deepEqual(
      filterReceipts(RECEIPTS, { ...ALL, year: 2026 }).map((r) => r.id),
      ['d'],
    );
    assert.deepEqual(
      filterReceipts(RECEIPTS, { ...ALL, status: 'annullata' }).map((r) => r.id),
      ['b'],
    );
  });

  it('cerca senza accenti né maiuscole in numero, pagante, partecipante e causale', () => {
    assert.deepEqual(
      filterReceipts(RECEIPTS, { ...ALL, query: 'niccolo' }).map((r) => r.id),
      ['b'],
    );
    assert.deepEqual(
      filterReceipts(RECEIPTS, { ...ALL, query: 'LIA' }).map((r) => r.id),
      ['c'],
    );
    assert.deepEqual(
      filterReceipts(RECEIPTS, { ...ALL, query: '7/2026' }).map((r) => r.id),
      ['d'],
    );
  });
});

describe('registryTotals', () => {
  it("conta emesse e annullate; l'importo è solo delle emesse", () => {
    assert.deepEqual(registryTotals(RECEIPTS), { issued: 3, cancelled: 1, amount: 170 });
  });
});

describe('incomeWithoutReceipt', () => {
  const txs = [
    tx({ id: 't1', date: '2027-03-01', description: 'Quota Lia Verdi' }),
    tx({ id: 't2', date: '2027-04-01', description: 'Quota Mario', receiptId: 'x' }),
    tx({ id: 't3', date: '2027-05-01', description: 'Spesa', income: null, expense: 20 }),
    tx({ id: 't4', date: '2027-06-01', description: 'Gadget', relatedMemberName: 'Niccolò' }),
    tx({ id: 't5', date: '15/07/2027', description: 'Quota con ricevuta' }),
  ];
  const receipts = [rc({ id: 'k', transactionId: 't5' })];

  it('solo entrate senza ricevuta, dalla più recente', () => {
    assert.deepEqual(
      incomeWithoutReceipt(txs, receipts, '').map((t) => t.id),
      ['t4', 't1'],
    );
  });

  it("una ricevuta annullata non conta: l'incasso torna tra quelli da fare", () => {
    const cancelled = [rc({ id: 'k', transactionId: 't5', status: 'annullata' })];
    assert.deepEqual(
      incomeWithoutReceipt(txs, cancelled, '').map((t) => t.id),
      ['t5', 't4', 't1'],
    );
  });

  it('cerca nella descrizione e nel nome collegato, senza accenti', () => {
    assert.deepEqual(
      incomeWithoutReceipt(txs, receipts, 'niccolo').map((t) => t.id),
      ['t4'],
    );
    assert.deepEqual(
      incomeWithoutReceipt(txs, receipts, 'verdi quota').map((t) => t.id),
      ['t1'],
    );
  });

  it('rispetta il limite', () => {
    assert.equal(incomeWithoutReceipt(txs, receipts, '', 1).length, 1);
  });
});

describe('numberingRulesFromForm', () => {
  it('valori validi', () => {
    const r = numberingRulesFromForm({ format: 'R-{n}/{anno}', minAge: '6', maxAge: '17', maxAmount: '250' });
    assert.equal(r.receiptNumberFormat, 'R-{n}/{anno}');
    assert.deepEqual(r.taxDeductionRules, { minAge: 6, maxAge: 17, maxAnnualAmountPerChild: 250 });
    assert.deepEqual(r.errors, {});
  });

  it('formato vuoto: quello predefinito; numeri illeggibili: valori di legge', () => {
    const r = numberingRulesFromForm({ format: ' ', minAge: '', maxAge: 'x', maxAmount: '' });
    assert.equal(r.receiptNumberFormat, '{n}/{anno}');
    assert.deepEqual(r.taxDeductionRules, { minAge: 5, maxAge: 18, maxAnnualAmountPerChild: 210 });
    assert.deepEqual(r.errors, {});
  });

  it('formato senza {n} ed età minima oltre la massima: errori', () => {
    const r = numberingRulesFromForm({ format: 'R/{anno}', minAge: '19', maxAge: '18', maxAmount: '210' });
    assert.equal(r.errors.format, 'receipts.rules.formatError');
    assert.equal(r.errors.ages, 'receipts.rules.agesError');
  });
});
