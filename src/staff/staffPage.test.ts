import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { AppState, AssociationProfile, CashTransaction, Member, StaffMember } from '../types';
import { calculateStaffAnnualSummary, DEFAULT_STAFF_THRESHOLDS } from '../utils/staff';
import { deleteStaffMemberFromState } from '../utils/storage';
import {
  emptyPaymentForm,
  emptyStaffForm,
  filterStaffPayments,
  legacyLinksFor,
  paymentDetailsFrom,
  paymentFormFrom,
  paymentTransaction,
  updatedPaymentTransaction,
  paymentWarning,
  projectedCompensation,
  restoreStaffMember,
  staffFormFor,
  staffMemberFromForm,
  thresholdsFormFor,
  thresholdsFromForm,
  validatePaymentForm,
  validateStaffForm,
  withLinkedMember,
  membershipNotice,
  membershipNoticeText,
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

describe('compenso E-3: tipo abituale, evento, modifica', () => {
  const sara: StaffMember = { id: 'st-3', name: 'Sara Ferrari', role: 'Guida', defaultPaymentKind: 'partita_iva' };

  it('il modulo parte dal tipo abituale del collaboratore', () => {
    assert.equal(emptyPaymentForm('st-3', profile, '2027-03-10', [anna, sara]).kind, 'partita_iva');
    assert.equal(emptyPaymentForm('st-1', profile, '2027-03-10', [anna, sara]).kind, 'compenso_sportivo');
  });

  it('collaboratore: tipo abituale salvato solo se partita IVA', () => {
    assert.equal(staffFormFor(sara, 2027).defaultKind, 'partita_iva');
    assert.equal(staffFormFor(anna, 2027).defaultKind, 'compenso_sportivo');
    const m = staffMemberFromForm({ ...staffFormFor(sara, 2027), defaultKind: 'compenso_sportivo' }, sara, 2027, () => 'x');
    assert.equal(m.defaultPaymentKind, undefined);
    const n = staffMemberFromForm({ ...emptyStaffForm(), name: 'Pia', defaultKind: 'partita_iva' }, null, 2027, () => 'x');
    assert.equal(n.defaultPaymentKind, 'partita_iva');
  });

  it('movimento: partita IVA e evento collegato', () => {
    const f = { ...emptyPaymentForm('st-3', profile, '2027-03-10', [sara]), amount: '300', eventId: 'ev-1', notes: 'Guida' };
    const t = paymentTransaction(f, [sara]);
    assert.equal(t.staffPaymentKind, 'partita_iva');
    assert.equal(t.relatedEventId, 'ev-1');
    assert.equal(t.description, 'Sara Ferrari - Prestazione con partita IVA (Guida)');
  });

  it('dettagli dalla descrizione: formato di oggi, vecchi tipi, descrizioni libere', () => {
    assert.equal(paymentDetailsFrom('Anna Bianchi - Quota lavoro sportivo dilettantistico (Campo)', 'Anna Bianchi'), 'Campo');
    assert.equal(paymentDetailsFrom('Anna Bianchi - Quota lavoro sportivo dilettantistico', 'Anna Bianchi'), '');
    assert.equal(paymentDetailsFrom('Anna Bianchi - Servizi guida ed escursioni (Apuane)', 'Anna Bianchi'), 'Servizi guida ed escursioni – Apuane');
    assert.equal(paymentDetailsFrom('Anna Bianchi - Progettazione e coordinamento', 'Anna Bianchi'), 'Progettazione e coordinamento');
    assert.equal(paymentDetailsFrom('Compenso Uscita - Anna Bianchi', 'Anna Bianchi'), 'Compenso Uscita - Anna Bianchi');
  });

  it('modifica: dal movimento al modulo e ritorno; la descrizione cambia solo se cambiano persona, tipo o dettagli', () => {
    const old = tx({
      id: 'p1', staffId: 'st-3', staffPaymentKind: 'compenso_sportivo', expense: 250, method: 'Paypal', accountId: 'paypal',
      relatedEventId: 'ev-2', receiptId: 'r-1', description: 'Compenso Uscita - Sara Ferrari',
    });
    const f = paymentFormFrom(old, profile);
    assert.deepEqual(
      [f.staffId, f.amount, f.kind, f.method, f.sourceAccount, f.eventId, f.notes, f.date],
      ['st-3', '250', 'compenso_sportivo', 'Paypal', 'paypal', 'ev-2', 'Compenso Uscita - Sara Ferrari', '2027-03-01'],
    );
    const sameText = updatedPaymentTransaction(old, f, { ...f, amount: '260,5' }, [sara]);
    assert.equal(sameText.expense, 260.5);
    assert.equal(sameText.description, 'Compenso Uscita - Sara Ferrari');
    assert.equal(sameText.receiptId, 'r-1');
    assert.equal(sameText.id, 'p1');
    const asVat = updatedPaymentTransaction(old, f, { ...f, kind: 'partita_iva', notes: 'Uscita' }, [sara]);
    assert.equal(asVat.staffPaymentKind, 'partita_iva');
    assert.equal(asVat.description, 'Sara Ferrari - Prestazione con partita IVA (Uscita)');
    const noEvent = updatedPaymentTransaction(old, f, { ...f, eventId: '', method: 'Bonifico' }, [sara]);
    assert.equal(noEvent.relatedEventId, undefined);
    assert.equal(noEvent.accountId, undefined);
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
    assert.equal(projectedCompensation(summary, 'partita_iva', '500'), 4000);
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
      { transaction: tx({ id: 'b' }), staffMember: luca, inferredKind: 'partita_iva' as const },
    ];
    assert.deepEqual(legacyLinksFor(matches, ['b']), [
      { transactionId: 'b', staffId: 'st-2', staffPaymentKind: 'partita_iva' },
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

  it('quietanza E-3: la clausola del D.Lgs. 36/2021 solo per il lavoro sportivo', () => {
    const q = (kind: 'compenso_sportivo' | 'partita_iva' | 'rimborso_spese') =>
      quietanzaHtml(profile, tx({ expense: 100, staffPaymentKind: kind }), DEFAULT_STAFF_THRESHOLDS);
    assert.match(q('compenso_sportivo'), /Quietanza di pagamento compenso sportivo/);
    assert.match(q('compenso_sportivo'), /D\.Lgs\. 36\/2021/);
    assert.match(q('partita_iva'), /Quietanza di pagamento fattura/);
    assert.doesNotMatch(q('partita_iva'), /36\/2021/);
    assert.match(q('rimborso_spese'), /Quietanza di rimborso spese/);
    assert.doesNotMatch(q('rimborso_spese'), /36\/2021/);
  });
});

describe('collaboratore collegato al socio (pacchetto E-4)', () => {
  const socio = {
    id: 'm-1',
    childName: 'Sara Ferrari',
    childFiscalCode: 'FRRSRA90A41E715X',
    parentPhone: '333 1234567',
    parentEmail: 'sara@example.org',
    membershipCardNumber: '42',
    isPaid: true,
    cardIssueDate: '2027-01-10',
    expiryDate: '2027-08-31',
  } as Member;
  const altro = { ...socio, id: 'm-2', childName: 'Luca Neri', childFiscalCode: 'NRELCU', parentPhone: '', parentEmail: 'luca@x.it' } as Member;

  it('scegliendo il socio i dati si riempiono; cambiando socio si aggiornano; quelli scritti a mano restano', () => {
    const a = withLinkedMember(emptyStaffForm(), socio, [socio, altro]);
    assert.equal(a.memberId, 'm-1');
    assert.deepEqual([a.name, a.fiscalCode, a.phone, a.email], ['Sara Ferrari', 'FRRSRA90A41E715X', '333 1234567', 'sara@example.org']);
    const b = withLinkedMember({ ...a, phone: '347 000' }, altro, [socio, altro]);
    assert.deepEqual([b.memberId, b.name, b.fiscalCode, b.phone, b.email], ['m-2', 'Luca Neri', 'NRELCU', '347 000', 'luca@x.it']);
    const none = withLinkedMember(b, null, [socio, altro]);
    assert.equal(none.memberId, '');
    assert.equal(none.name, 'Luca Neri');
  });

  it('collegare più tardi: non cancella i dati già scritti e si salva memberId; scollegare lo toglie', () => {
    const existing: StaffMember = { id: 'st-9', name: 'Sara F.', role: 'Guida', phone: '349 1' };
    const form = withLinkedMember(staffFormFor(existing, 2027), socio, [socio]);
    assert.deepEqual([form.name, form.phone, form.fiscalCode], ['Sara F.', '349 1', 'FRRSRA90A41E715X']);
    const saved = staffMemberFromForm(form, existing, 2027, () => 'x');
    assert.equal(saved.memberId, 'm-1');
    const unlinked = staffMemberFromForm({ ...form, memberId: '' }, saved, 2027, () => 'x');
    assert.equal('memberId' in unlinked, false);
    assert.equal(staffMemberFromForm(withLinkedMember(emptyStaffForm(), socio, [socio]), null, 2027, () => 'n').memberId, 'm-1');
  });

  it('avviso del compenso: niente se la tessera vale alla data; altrimenti una riga', () => {
    const linked: StaffMember = { id: 'st-1', name: 'Sara Ferrari', role: 'Guida', memberId: 'm-1' };
    assert.equal(membershipNotice(linked, [socio], '2027-05-15'), null);
    assert.equal(membershipNoticeText(membershipNotice({ ...linked, memberId: undefined }, [socio], '2027-05-15')), 'Non è collegato a un socio.');
    assert.equal(membershipNoticeText(membershipNotice({ ...linked, memberId: 'gone' }, [socio], '2027-05-15')), 'Non è collegato a un socio.');
    assert.equal(membershipNoticeText(membershipNotice(linked, [socio], '2027-09-02')), 'Tessera scaduta il 31/08/2027.');
    assert.equal(membershipNoticeText(membershipNotice(linked, [socio], '2027-01-05')), 'Tessera valida dal 10/01/2027.');
    assert.equal(membershipNoticeText(membershipNotice(linked, [{ ...socio, isPaid: false }], '2027-05-15')), 'Tessera da pagare.');
    assert.equal(membershipNoticeText(membershipNotice(linked, [{ ...socio, membershipCardNumber: '' }], '2027-05-15')), 'Tessera non ancora emessa.');
  });
});
