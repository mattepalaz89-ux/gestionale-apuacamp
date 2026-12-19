import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { AssociationProfile, CashTransaction, EventBooking, GadgetOrder, IssuedReceipt, Member } from '../types';
import { createDefaultAppState } from '../utils/storage';
import {
  buildIssuedReceipt,
  emailTemplateForItems,
  initialReceiptDraft,
  normalizeReceiptPaymentMethod,
  proposedReceiptNumber,
  quickLineItem,
  receiptParties,
  receiptPdfFileName,
} from './receiptIssue';

const profile: AssociationProfile = { ...createDefaultAppState(2027).profile, activeYear: 2027, name: 'ASD Prova' };
let n = 0;
const makeId = (prefix: string) => `${prefix}-${++n}`;

const rc = (over: Partial<IssuedReceipt>): IssuedReceipt => ({
  id: 'r1',
  year: 2027,
  progressive: 1,
  number: '1/2027',
  issueDate: '2027-02-01',
  status: 'emessa',
  payerName: 'Anna Rossi',
  description: 'Quota campo',
  amount: 100,
  paymentMethod: 'Bonifico',
  ...over,
});

const member = {
  id: 'm1',
  childName: 'Lia Verdi',
  parentName: 'Paola Verdi',
  parentEmail: 'paola@example.it',
  parentPhone: '333',
  childFiscalCode: 'VRDLIA',
  parentFiscalCode: 'VRDPLA',
  childAddress: 'Via Roma 1',
  insuranceType: 'Gold',
  voucherBalance: 30,
} as unknown as Member;

const booking = {
  id: 'b1',
  memberId: 'm1',
  eventName: 'Campo estivo',
  childName: 'Lia Verdi',
  parentName: 'Paola Verdi',
  basePrice: 200,
  totalPrice: 180,
  balanceAmount: 0,
  isBalancePaid: true,
  paymentMethod: 'Contanti',
  discountType: 'fixed',
  discountValue: 20,
  discountLabel: 'Fratelli',
  voucherApplied: 0,
} as unknown as EventBooking;

describe('initialReceiptDraft', () => {
  it('socio senza altro: una voce tessera, numero proposto e data di oggi', () => {
    const d = initialReceiptDraft({ member, receipts: [rc({})], profile }, '2027-03-05', makeId);
    assert.equal(d.docType, 'ricevuta');
    assert.equal(d.docDate, '2027-03-05');
    assert.equal(d.receiptNumber, proposedReceiptNumber([rc({})], 'ricevuta', 2027, profile.receiptNumberFormat));
    assert.equal(d.loadedReceiptId, null);
    assert.equal(d.lineItems.length, 1);
    assert.equal(d.lineItems[0].category, 'tessera');
    assert.equal(d.emailTemplateId, 'ricevuta_tessera');
    assert.equal(d.paymentMethod, 'Bonifico');
  });

  it('iscrizione con saldo da pagare: sollecito senza sconto', () => {
    const b = { ...booking, isBalancePaid: false, balanceAmount: 60 } as EventBooking;
    const d = initialReceiptDraft({ booking: b, receipts: [], profile }, '2027-03-05', makeId);
    assert.equal(d.docType, 'sollecito');
    assert.equal(d.receiptNumber, 'S-2027');
    assert.equal(d.lineItems[0].amount, 60);
    assert.equal(d.discountType, 'none');
    assert.equal(d.discountLabel, '');
  });

  it("iscrizione pagata: ricevuta con prezzo base e sconto dell'iscrizione", () => {
    const d = initialReceiptDraft({ booking, receipts: [], profile }, '2027-03-05', makeId);
    assert.equal(d.docType, 'ricevuta');
    assert.equal(d.lineItems[0].amount, 200);
    assert.equal(d.lineItems[0].title, 'Iscrizione Attività / Evento: Campo estivo');
    assert.equal(d.discountType, 'fixed');
    assert.equal(d.discountValue, 20);
    assert.equal(d.discountLabel, 'Fratelli');
    assert.equal(d.paymentMethod, 'Contanti');
  });

  it('ricevuta già nel registro: riapre numero, data, voci e pagamento', () => {
    const existing = rc({
      id: 'r9',
      number: '7/2027',
      issueDate: '2027-01-20',
      paymentMethod: 'POS',
      lineItems: [{ id: 'x', category: 'gadget', title: 'Maglietta', amount: 15, enabled: true }],
    });
    const d = initialReceiptDraft(
      { member, existingReceipt: existing, receipts: [existing], profile },
      '2027-03-05',
      makeId,
    );
    assert.equal(d.loadedReceiptId, 'r9');
    assert.equal(d.receiptNumber, '7/2027');
    assert.equal(d.docDate, '2027-01-20');
    assert.equal(d.paymentMethod, 'POS');
    assert.deepEqual(
      d.lineItems.map((l) => l.title),
      ['Maglietta'],
    );
  });

  it('movimento della cassa già ricevuto: trova la ricevuta dal movimento', () => {
    const tx = {
      id: 't1',
      date: '2027-02-10',
      category: 'Tessere',
      income: 25,
      method: 'Contanti',
      description: 'Tessera',
    } as unknown as CashTransaction;
    const existing = rc({ id: 'r5', transactionId: 't1', number: '5/2027', issueDate: '2027-02-10' });
    const d = initialReceiptDraft({ transaction: tx, receipts: [existing], profile }, '2027-03-05', makeId);
    assert.equal(d.loadedReceiptId, 'r5');
    assert.equal(d.receiptNumber, '5/2027');
  });

  it('movimento senza ricevuta: data del movimento, voce e modello email dalla categoria', () => {
    const tx = {
      id: 't2',
      date: '2027-02-11',
      category: 'Gadget',
      income: 12,
      method: 'Contanti',
      description: 'Cappellino',
    } as unknown as CashTransaction;
    const d = initialReceiptDraft({ transaction: tx, receipts: [], profile }, '2027-03-05', makeId);
    assert.equal(d.docDate, '2027-02-11');
    assert.equal(d.lineItems[0].category, 'gadget');
    assert.equal(d.lineItems[0].amount, 12);
    assert.equal(d.emailTemplateId, 'ricevuta_gadget');
  });

  it('ordine gadget: voce gadget e modello email gadget', () => {
    const order = {
      id: 'g1',
      gadgetName: 'Felpa',
      variant: 'M',
      quantity: 2,
      totalPrice: 50,
      date: '2027-02-12',
      paymentMethod: 'POS',
    } as unknown as GadgetOrder;
    const d = initialReceiptDraft({ gadgetOrder: order, receipts: [], profile }, '2027-03-05', makeId);
    assert.equal(d.docDate, '2027-02-12');
    assert.equal(d.lineItems[0].category, 'gadget');
    assert.equal(d.lineItems[0].amount, 50);
    assert.equal(d.emailTemplateId, 'ricevuta_gadget');
  });
});

describe('proposedReceiptNumber', () => {
  it('ricevuta: il primo progressivo libero dell’anno; preventivo e sollecito: P-/S-', () => {
    assert.equal(
      proposedReceiptNumber([rc({}), rc({ id: 'r2', progressive: 2, number: '2/2027' })], 'ricevuta', 2027),
      '3/2027',
    );
    assert.equal(proposedReceiptNumber([rc({})], 'ricevuta', 2028), '1/2028');
    assert.equal(proposedReceiptNumber([], 'preventivo', 2027), 'P-2027');
    assert.equal(proposedReceiptNumber([], 'sollecito', 2027), 'S-2027');
  });
});

describe('quickLineItem', () => {
  const opts = { profile, member, events: [], gadgets: [], now: new Date('2027-03-05T10:00:00') };
  it('voce libera: contributo attività da 25 €', () => {
    const li = quickLineItem('libera', { ...opts, id: 'li-1' });
    assert.deepEqual(li, {
      id: 'li-1',
      category: 'evento',
      title: 'Contributo Attività Istituzionale',
      subtitle: '',
      amount: 25,
      enabled: true,
    });
  });
  it('mensile doposcuola: 80 € con il mese corrente', () => {
    const li = quickLineItem('doposcuola', { ...opts, id: 'li-2' });
    assert.equal(li.amount, 80);
    assert.match(li.title, /marzo 2027/);
  });
  it('evento: il primo evento con il prezzo soci', () => {
    const li = quickLineItem('evento', { ...opts, id: 'li-3', events: [{ name: 'Uscita', memberPrice: 30 } as never] });
    assert.equal(li.title, 'Iscrizione Evento: Uscita');
    assert.equal(li.amount, 30);
  });
});

describe('emailTemplateForItems', () => {
  const li = (category: 'tessera' | 'evento' | 'gadget' | 'doposcuola') => ({
    id: category,
    category,
    title: '',
    amount: 1,
    enabled: true,
  });
  it('sceglie il modello dalla voce più specifica', () => {
    assert.equal(emailTemplateForItems([li('tessera'), li('doposcuola')]), 'ricevuta_doposcuola');
    assert.equal(emailTemplateForItems([li('tessera'), li('evento')]), 'ricevuta_evento');
    assert.equal(emailTemplateForItems([li('gadget')]), 'ricevuta_gadget');
    assert.equal(emailTemplateForItems([li('tessera')]), 'ricevuta_tessera');
    assert.equal(emailTemplateForItems([{ ...li('evento'), enabled: false }]), 'ricevuta_tessera');
  });
});

describe('normalizeReceiptPaymentMethod', () => {
  it('riconduce il testo libero ai metodi del registro', () => {
    assert.equal(normalizeReceiptPaymentMethod('contanti'), 'Contanti');
    assert.equal(normalizeReceiptPaymentMethod('PayPal'), 'Paypal');
    assert.equal(normalizeReceiptPaymentMethod('POS'), 'POS');
    assert.equal(normalizeReceiptPaymentMethod('Carta'), 'Bancomat');
    assert.equal(normalizeReceiptPaymentMethod('online'), 'Pagam Online');
    assert.equal(normalizeReceiptPaymentMethod(''), 'Bonifico');
  });
});

describe('receiptParties', () => {
  it('dal socio; senza dati usa le diciture di ripiego', () => {
    const p = receiptParties({ member, receipts: [], profile }, null);
    assert.equal(p.childName, 'Lia Verdi');
    assert.equal(p.parentEmail, 'paola@example.it');
    assert.equal(p.memberId, 'm1');
    const empty = receiptParties({ receipts: [], profile }, null);
    assert.equal(empty.childName, 'Socio Tesserato');
    assert.equal(empty.parentEmail, '');
  });
  it('dalla ricevuta già emessa quando non c’è il socio', () => {
    const p = receiptParties(
      { receipts: [], profile },
      rc({ participantName: 'Leo', payerEmail: 'a@b.it', memberId: 'm7' }),
    );
    assert.equal(p.childName, 'Leo');
    assert.equal(p.parentName, 'Anna Rossi');
    assert.equal(p.parentEmail, 'a@b.it');
    assert.equal(p.memberId, 'm7');
  });
  it('movimento di chi non è socio (es. buono regalo): chi paga è il nome del movimento', () => {
    const transaction = {
      id: 't',
      date: '2027-03-05',
      category: 'Altro',
      income: 50,
      expense: null,
      method: 'Contanti',
      description: 'Buono',
      relatedMemberName: 'Nonna Pina',
    } as CashTransaction;
    const p = receiptParties({ transaction, receipts: [], profile }, null);
    assert.equal(p.childName, 'Nonna Pina');
    assert.equal(p.parentName, 'Nonna Pina');
  });
});

describe('buildIssuedReceipt', () => {
  const base = {
    receiptNumber: ' 3/2027 ',
    docYear: 2027,
    docDate: '2027-03-05',
    isManualNumber: false,
    loaded: null,
    receipts: [rc({}), rc({ id: 'r2', progressive: 2, number: '2/2027' })],
    receiptId: 'new-1',
    parties: receiptParties({ member, receipts: [], profile }, null),
    recipientEmail: '',
    forTaxDeduction: true,
    amount: 40,
    paymentMethod: 'contanti',
    description: 'Tessera',
    lineItems: [{ id: 'a', category: 'tessera' as const, title: 'Tessera', amount: 40, enabled: true }],
    context: { member, receipts: [], profile },
    nowIso: '2027-03-05T10:00:00.000Z',
  };

  it('nuova ricevuta: progressivo successivo, metodo normalizzato, email del genitore', () => {
    const r = buildIssuedReceipt(base);
    assert.equal(r.id, 'new-1');
    assert.equal(r.number, '3/2027');
    assert.equal(r.progressive, 3);
    assert.equal(r.paymentMethod, 'Contanti');
    assert.equal(r.payerEmail, 'paola@example.it');
    assert.equal(r.status, 'emessa');
    assert.equal(r.memberId, 'm1');
    assert.equal(r.createdAt, '2027-03-05T10:00:00.000Z');
  });

  it('numero scritto a mano: progressivo dal numero', () => {
    const r = buildIssuedReceipt({ ...base, receiptNumber: '12/2027', isManualNumber: true });
    assert.equal(r.progressive, 12);
    assert.equal(r.manualNumber, true);
  });

  it('ristampa: conserva progressivo, PDF su Drive, stato annullata e data di creazione', () => {
    const loaded = rc({
      id: 'r1',
      progressive: 1,
      driveFileId: 'f1',
      status: 'annullata',
      cancelReason: 'x',
      createdAt: '2027-02-01T00:00:00Z',
    });
    const r = buildIssuedReceipt({ ...base, loaded, receiptId: 'r1', receiptNumber: '1/2027' });
    assert.equal(r.progressive, 1);
    assert.equal(r.driveFileId, 'f1');
    assert.equal(r.status, 'annullata');
    assert.equal(r.cancelReason, 'x');
    assert.equal(r.createdAt, '2027-02-01T00:00:00Z');
  });
});

describe('receiptPdfFileName', () => {
  it('titolo e nome senza caratteri strani', () => {
    assert.equal(
      receiptPdfFileName('Ricevuta Non Fiscale', "Lia D'Amico", '2027-03-05'),
      'Ricevuta_Non_Fiscale_Lia_D_Amico_2027-03-05.pdf',
    );
  });
});
