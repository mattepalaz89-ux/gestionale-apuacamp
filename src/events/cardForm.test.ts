import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { EventBooking, Member } from '../types';
import { INITIAL_ASSOCIATION_PROFILE } from '../data/initialData';
import { pendingCardNumberLabel } from '../utils/affiliation';
import {
  bookingFromCard,
  cardFormFrom,
  cardTransaction,
  memberFromCard,
  validateCard,
  withIssueDate,
  withValidity,
} from './cardForm';

// Redesign tappa 2b-1f — tessera dall'iscrizione (EVE-25).

const bk: EventBooking = {
  id: 'bk-1', eventId: 'ev-1', eventName: 'Uscita', childName: 'Zeno Nuovo', parentName: 'Ada Nuovo', parentEmail: 'a@x.it',
  parentPhone: '333', confirmed: true, depositAmount: 0, balanceAmount: 100, isDepositPaid: false, isBalancePaid: false,
  totalPrice: 100, annualCardValid: false, extraInsurancePaid: false, paymentMethod: 'Contanti', notes: 'Dorme poco',
};
const anna = {
  id: 'm-1', childName: 'Anna Rossi', birthDate: '01/02/2018', birthPlace: 'Massa', group: '6-11', childFiscalCode: 'RSSNNA',
  childAddress: 'Via Roma 1', parentName: 'Paola Rossi', parentFiscalCode: '', parentPhone: '', parentEmail: 'p@x.it',
  membershipCardNumber: 'T-9', isPaid: false, cardIssueDate: '2027-02-01', expiryDate: '31/12/2027', cardValidityType: 'solare',
  insuranceType: 'Platinum', photoConsent: false, allergies: 'Arachidi', notesConditions: '', formSignedAndArchived: true,
  voucherBalance: 15,
} as Member;
const profile = { ...INITIAL_ASSOCIATION_PROFILE, affiliation: 'Affiliata CSEN' };

describe('cardFormFrom', () => {
  it('con il socio: i dati del socio, contatti mancanti presi dall\'iscrizione, niente incasso', () => {
    const v = cardFormFrom(bk, anna, '2027-03-10');
    assert.equal(v.childName, 'Anna Rossi');
    assert.equal(v.cardNumber, 'T-9');
    assert.equal(v.insurance, 'Platinum');
    assert.equal(v.issueDate, '2027-02-01');
    assert.equal(v.expiryDate, '31/12/2027');
    assert.equal(v.parentPhone, '333');
    assert.equal(v.cardPaid, false);
    assert.equal(v.photoConsent, false);
    assert.equal(v.notesConditions, 'Dorme poco');
    assert.equal(v.recordCash, false);
    assert.equal(v.cardAmount, '20');
    assert.equal(v.method, 'Contanti');
    assert.equal(v.cashDate, '2027-03-10');
  });
  it('senza socio: nome e contatti dell\'iscrizione, tessera pagata con incasso; da settembre formula 365', () => {
    const v = cardFormFrom(bk, undefined, '2027-09-14');
    assert.equal(v.childName, 'Zeno Nuovo');
    assert.equal(v.parentName, 'Ada Nuovo');
    assert.equal(v.cardNumber, '');
    assert.equal(v.validity, 'tessera_365');
    assert.equal(v.expiryDate, '14/09/2028');
    assert.equal(v.cardPaid, true);
    assert.equal(v.recordCash, true);
    assert.equal(v.photoConsent, true);
    assert.equal(cardFormFrom(bk, undefined, '2027-03-10').validity, 'solare');
  });
});

describe('withIssueDate / withValidity', () => {
  const v365 = cardFormFrom(bk, undefined, '2027-09-14');
  it('emissione prima di settembre: la formula torna solare e scade il 31/12', () => {
    const v = withIssueDate(v365, '2027-03-10');
    assert.equal(v.validity, 'solare');
    assert.equal(v.expiryDate, '31/12/2027');
  });
  it('emissione da settembre: la 365 resta e scade dopo un anno', () => {
    const v = withIssueDate(v365, '2027-10-02');
    assert.equal(v.validity, 'tessera_365');
    assert.equal(v.expiryDate, '02/10/2028');
  });
  it('cambio di formula: scadenza ricalcolata', () => {
    assert.equal(withValidity(v365, 'solare').expiryDate, '31/12/2027');
  });
});

describe('validateCard', () => {
  const v = cardFormFrom(bk, undefined, '2027-03-10');
  it('nome vuoto è un errore', () => {
    assert.equal(validateCard({ ...v, childName: '  ' }).childName, 'events.cardForm.errors.childName');
  });
  it('quota non valida è un errore solo se si registra l\'incasso', () => {
    assert.equal(validateCard({ ...v, cardAmount: 'abc' }).cardAmount, 'events.eventForm.errors.amount');
    assert.equal(validateCard({ ...v, cardAmount: 'abc', recordCash: false }).cardAmount, undefined);
    assert.deepEqual(validateCard(v), {});
  });
});

describe('memberFromCard / bookingFromCard', () => {
  it('socio esistente: conserva indirizzo e buono, numero vuoto → "in emissione", codice fiscale maiuscolo', () => {
    const v = { ...cardFormFrom(bk, anna, '2027-03-10'), cardNumber: ' ', childFiscalCode: 'rssnna18', cardPaid: true };
    const m = memberFromCard(v, anna, profile);
    assert.equal(m.childAddress, 'Via Roma 1');
    assert.equal(m.voucherBalance, 15);
    assert.equal(m.formSignedAndArchived, true);
    assert.equal(m.membershipCardNumber, pendingCardNumberLabel(profile));
    assert.equal(m.childFiscalCode, 'RSSNNA18');
    assert.equal(m.isPaid, true);
  });
  it('socio nuovo: modulo da firmare e mail da inviare', () => {
    const m = memberFromCard(cardFormFrom(bk, undefined, '2027-03-10'), undefined, profile);
    assert.equal(m.childName, 'Zeno Nuovo');
    assert.equal(m.childAddress, '');
    assert.equal(m.parentFiscalCode, '');
    assert.equal(m.formSignedAndArchived, false);
    assert.equal(m.confirmationEmailSent, false);
  });
  it('iscrizione collegata al socio con nomi aggiornati e tessera valida se pagata', () => {
    const v = { ...cardFormFrom(bk, undefined, '2027-03-10'), childName: ' Zeno Nuovissimo ' };
    const b = bookingFromCard(bk, v, 'm-9');
    assert.equal(b.memberId, 'm-9');
    assert.equal(b.childName, 'Zeno Nuovissimo');
    assert.equal(b.annualCardValid, true);
    assert.equal(b.totalPrice, 100);
  });
});

describe('cardTransaction', () => {
  const v = cardFormFrom(bk, undefined, '2027-03-10');
  it('"20,5" → incasso di 20,5 in "Tessere" collegato all\'iscrizione', () => {
    const tx = cardTransaction({ ...v, cardAmount: '20,5', cashDate: '2027-03-12' }, bk, 'm-9');
    assert.ok(tx);
    assert.equal(tx.income, 20.5);
    assert.equal(tx.expense, null);
    assert.equal(tx.category, 'Tessere');
    assert.equal(tx.bookingId, 'bk-1');
    assert.equal(tx.memberId, 'm-9');
    assert.equal(tx.relatedEventId, 'ev-1');
    assert.equal(tx.date, '2027-03-12');
    assert.equal(tx.method, 'Contanti');
    assert.equal(tx.description, 'Tessera Annuale (Gold) - Zeno Nuovo (da Evento Uscita)');
  });
  it('quota vuota, tessera non pagata o incasso non scelto: nessun movimento', () => {
    assert.equal(cardTransaction({ ...v, cardAmount: '' }, bk, 'm-9'), null);
    assert.equal(cardTransaction({ ...v, cardPaid: false }, bk, 'm-9'), null);
    assert.equal(cardTransaction({ ...v, recordCash: false }, bk, 'm-9'), null);
  });
});
