import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { AppState, AssociationProfile, CashTransaction, StaffMember } from '../types';
import { calculateStaffAnnualSummary, DEFAULT_STAFF_THRESHOLDS } from '../utils/staff';
import { deleteStaffMemberFromState } from '../utils/storage';
import {
  emptyPaymentForm,
  emptyStaffForm,
  filterStaffPayments,
  legacyLinksFor,
  paymentTransaction,
  paymentWarning,
  projectedCompensation,
  restoreStaffMember,
  staffFormFor,
  staffMemberFromForm,
  thresholdsFormFor,
  thresholdsFromForm,
  validatePaymentForm,
  validateStaffForm,
} from './staffPage';
import { quietanzaHtml } from './quietanza';

const anna: StaffMember = {
  id: 'st-1',
  name: 'Anna Bianchi',
  role: 'Istruttrice',
  otherAssociationsCompensation: 1000,
};
const luca: StaffMember = { id: 'st-2', name: 'Luca Verdi', role: 'Guida' };
const tx = (over: Partial<CashTransaction>): CashTransaction =>
  ({
    id: 't',
    date: '2027-03-01',
    category: 'Staff',
    method: 'Bonifico',
    income: null,
    expense: 100,
    description: '',
    ...over,
  }) as CashTransaction;
const profile = { name: 'ASD Monti', activeYear: 2027 } as AssociationProfile;

describe('collaboratore', () => {
  it('nuovo: nome obbligatorio, compensi altre ASD numero ≥ 0 (anche con la virgola)', () => {
    assert.deepEqual(validateStaffForm({ ...emptyStaffForm(), name: ' ', otherComp: '-3' }), {
      name: 'staff.form.nameError',
      otherComp: 'staff.form.amountError',
    });
    const m = staffMemberFromForm(
      { ...emptyStaffForm(), name: ' Anna ', otherComp: '1.200,5'.replace('.', '') },
      null,
      2027,
      () => 'st-9',
    );
    assert.equal(m.id, 'st-9');
    assert.equal(m.name, 'Anna');
    assert.equal(m.otherAssociationsCompensation, 1200.5);
    assert.deepEqual(m.otherAssociationsCompensationByYear, { 2027: 1200.5 });
  });

  it('modifica: tiene gli altri anni e i campi vuoti diventano assenti', () => {
    const old: StaffMember = { ...anna, fiscalCode: 'X', otherAssociationsCompensationByYear: { 2026: 300 } };
    const f = staffFormFor(old, 2027);
    assert.equal(f.otherComp, '1000');
    const m = staffMemberFromForm({ ...f, fiscalCode: '', otherComp: '500' }, old, 2027, () => 'no');
    assert.equal(m.id, 'st-1');
    assert.equal(m.fiscalCode, undefined);
    assert.deepEqual(m.otherAssociationsCompensationByYear, { 2026: 300, 2027: 500 });
  });

  it('eliminato e rimesso con «Annulla»: torna al suo posto e i pagamenti tornano suoi', () => {
    const state = {
      staff: [anna, luca],
      transactions: [tx({ id: 'a', staffId: 'st-1' }), tx({ id: 'b', staffId: 'st-2' }), tx({ id: 'c' })],
    } as AppState;
    const linked = state.transactions.filter((t) => t.staffId === 'st-1').map((t) => t.id);
    const gone = deleteStaffMemberFromState(state, 'st-1');
    assert.equal(gone.transactions[0].staffId, undefined);
    const back = restoreStaffMember(gone, anna, 0, linked);
    assert.deepEqual(
      back.staff.map((s) => s.id),
      ['st-1', 'st-2'],
    );
    assert.equal(back.transactions[0].staffId, 'st-1');
    assert.equal(back.transactions[2].staffId, undefined);
    assert.equal(restoreStaffMember(back, anna, 0, linked), back, 'già presente: nessun cambiamento');
  });
});

describe('compenso', () => {
  it('errori: collaboratore, importo, data', () => {
    const f = { ...emptyPaymentForm('', profile, '2027-03-10'), amount: '0' };
    assert.deepEqual(validatePaymentForm({ ...f, date: '' }, [anna]), {
      staffId: 'staff.pay.staffError',
      amount: 'staff.pay.amountError',
      date: 'staff.pay.dateError',
    });
  });

  it('movimento in cassa: uscita Staff collegata, causale con tipo e note, conto solo con PayPal', () => {
    const f = { ...emptyPaymentForm('st-1', profile, '2027-03-10'), amount: '80,5', notes: 'Campo estivo' };
    const t = paymentTransaction(f, [anna]);
    assert.equal(t.expense, 80.5);
    assert.equal(t.category, 'Staff');
    assert.equal(t.staffId, 'st-1');
    assert.equal(t.date, '2027-03-10');
    assert.equal(t.description, 'Anna Bianchi - Quota lavoro sportivo dilettantistico (Campo estivo)');
    assert.equal(t.accountId, undefined);
    assert.equal(paymentTransaction({ ...f, method: 'Paypal', sourceAccount: 'paypal' }, [anna]).accountId, 'paypal');
  });

  it('soglie dopo il pagamento: i rimborsi non contano; avvisi preavviso, INPS, IRPEF', () => {
    const summary = calculateStaffAnnualSummary(
      anna,
      [tx({ staffId: 'st-1', expense: 3000 })],
      2027,
      DEFAULT_STAFF_THRESHOLDS,
    );
    assert.equal(projectedCompensation(summary, 'compenso_sportivo', '500'), 4500);
    assert.equal(projectedCompensation(summary, 'rimborso_spese', '500'), 4000);
    const th = DEFAULT_STAFF_THRESHOLDS;
    assert.equal(paymentWarning(3000, th), null);
    assert.equal(paymentWarning(4500, th), 'warning');
    assert.equal(paymentWarning(5200, th), 'inps');
    assert.equal(paymentWarning(16000, th), 'irpef');
  });
});

describe('soglie, registro, pagamenti vecchi, quietanza', () => {
  it('soglie: stessi limiti di prima', () => {
    assert.deepEqual(thresholdsFormFor(DEFAULT_STAFF_THRESHOLDS), { inps: '5000', irpef: '15000', warn: '80' });
    assert.deepEqual(thresholdsFromForm({ inps: '50', irpef: 'x', warn: '120' }), {
      inpsExemption: 100,
      irpefExemption: 15000,
      warningPercent: 99,
    });
  });

  it('registro: tutti i pagamenti staff dal più recente, oppure quelli di un collaboratore', () => {
    const list = [
      tx({ id: 'a', date: '2027-01-05', staffId: 'st-1' }),
      tx({ id: 'b', date: '2027-02-05', staffId: 'st-2' }),
      tx({ id: 'c', date: '2027-03-05', category: 'Spese', description: 'Affitto' }),
      tx({ id: 'd', date: '2027-01-20', description: 'Compenso Anna Bianchi' }),
    ];
    const summaries = [anna, luca].map((s) => calculateStaffAnnualSummary(s, list, 2027, DEFAULT_STAFF_THRESHOLDS));
    assert.deepEqual(
      filterStaffPayments(list, summaries, 'ALL').map((t) => t.id),
      ['b', 'd', 'a'],
    );
    assert.deepEqual(
      filterStaffPayments(list, summaries, 'st-1').map((t) => t.id),
      ['d', 'a'],
    );
  });

  it('collega i vecchi pagamenti scelti con il tipo dedotto', () => {
    const matches = [
      { transaction: tx({ id: 'a' }), staffMember: anna, inferredKind: 'compenso_sportivo' as const },
      { transaction: tx({ id: 'b' }), staffMember: luca, inferredKind: 'servizi_guida' as const },
    ];
    assert.deepEqual(legacyLinksFor(matches, ['b']), [
      { transactionId: 'b', staffId: 'st-2', staffPaymentKind: 'servizi_guida' },
    ]);
  });

  it("quietanza: dati dell'ASD, importo, causale, data 01/03/2027, clausola, testo protetto", () => {
    const html = quietanzaHtml(
      { ...profile, fiscalCode: '9100', president: 'Mario <Presidente>' } as AssociationProfile,
      tx({ expense: 250, description: 'Anna Bianchi - Compenso Sportivo' }),
      DEFAULT_STAFF_THRESHOLDS,
    );
    assert.match(html, /ASD Monti/);
    assert.match(html, /01\/03\/2027/);
    assert.match(html, /250,00/);
    assert.match(html, /Anna Bianchi - Compenso Sportivo/);
    assert.match(html, /D\.Lgs\. 36\/2021/);
    assert.match(html, /Mario &lt;Presidente&gt;/);
    assert.doesNotMatch(html, /<Presidente>/);
  });
});
