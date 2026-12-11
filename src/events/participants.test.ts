import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { EventBooking, Member } from '../types';
import { findBookingMember, linkBookingToMember, participantNeeds, paymentState, telHref } from './participants';

const booking = (over: Partial<EventBooking> = {}): EventBooking => ({
  id: 'bk-1', eventId: 'ev-1', eventName: 'Uscita', childName: 'Anna Rossi', parentName: 'Ada Rossi',
  confirmed: true, depositAmount: 30, balanceAmount: 70, isDepositPaid: false, isBalancePaid: false,
  totalPrice: 100, annualCardValid: false, extraInsurancePaid: false, paymentMethod: 'Bonifico',
  ...over,
});

const member = (over: Partial<Member> = {}): Member =>
  ({ id: 'm-1', childName: 'Anna Rossi', allergies: '', notesConditions: '', photoConsent: true, ...over }) as Member;

describe('paymentState: stato del pagamento (scelta 8)', () => {
  it('totale 0 → pagato', () => {
    assert.equal(paymentState(booking({ totalPrice: 0 })), 'paid');
  });
  it('caparra pagata e saldo no → caparra versata', () => {
    assert.equal(paymentState(booking({ isDepositPaid: true })), 'deposit');
  });
  it('caparra 0 e saldo pagato → pagato', () => {
    assert.equal(paymentState(booking({ depositAmount: 0, balanceAmount: 100, isBalancePaid: true })), 'paid');
  });
  it('niente pagato → da pagare', () => {
    assert.equal(paymentState(booking()), 'due');
  });
  it('caparra non pagata e saldo pagato → da pagare', () => {
    assert.equal(paymentState(booking({ isBalancePaid: true })), 'due');
  });
  it('caparra e saldo pagati → pagato', () => {
    assert.equal(paymentState(booking({ isDepositPaid: true, isBalancePaid: true })), 'paid');
  });
});

describe('participantNeeds: bisogni speciali di ogni iscritto', () => {
  it('iscrizione non confermata con socio allergico: le allergie ci sono', () => {
    const needs = participantNeeds(booking({ confirmed: false }), member({ allergies: 'Arachidi' }));
    assert.equal(needs.allergies, 'Arachidi');
    assert.equal(needs.hasAny, true);
  });
  it('socio senza consenso foto → noPhoto', () => {
    const needs = participantNeeds(booking(), member({ photoConsent: false }));
    assert.equal(needs.noPhoto, true);
    assert.equal(needs.hasAny, true);
  });
  it('condizioni del socio e note dell\'iscrizione unite da " · "', () => {
    const needs = participantNeeds(booking({ notes: 'Arriva tardi' }), member({ notesConditions: 'Asma' }));
    assert.equal(needs.conditions, 'Asma · Arriva tardi');
  });
  it('senza socio e senza note → nessun bisogno', () => {
    assert.deepEqual(participantNeeds(booking(), undefined), { allergies: '', conditions: '', noPhoto: false, hasAny: false });
  });
});

describe('findBookingMember: il socio dell\'iscrizione', () => {
  const twins = [member({ id: 'm-1' }), member({ id: 'm-2' })];
  it('con due omonimi usa il memberId', () => {
    assert.equal(findBookingMember(booking({ memberId: 'm-2' }), twins)?.id, 'm-2');
  });
  it('senza memberId trova il nome ignorando maiuscole e spazi ai lati', () => {
    assert.equal(findBookingMember(booking({ childName: ' anna rossi ' }), [member({ id: 'm-9' })])?.id, 'm-9');
  });
  it('nessuno con quel nome → undefined', () => {
    assert.equal(findBookingMember(booking({ childName: 'Zeno' }), twins), undefined);
  });
});

describe('telHref: link per chiamare', () => {
  it('tiene il + e le cifre', () => {
    assert.equal(telHref('+39 333 12.34.567'), 'tel:+393331234567');
  });
  it('toglie parentesi e trattini', () => {
    assert.equal(telHref('(0585) 123-456'), 'tel:0585123456');
  });
  it('senza cifre o assente → null', () => {
    assert.equal(telHref('—'), null);
    assert.equal(telHref(undefined), null);
  });
  it('meno di 6 cifre → null', () => {
    assert.equal(telHref('12345'), null);
  });
});

describe('linkBookingToMember: omonimi (redesign 2b-1f, EVE-32)', () => {
  it('collega il socio scelto, prende i contatti mancanti e la tessera', () => {
    const cand = member({ id: 'm-2', parentName: 'Bea Rossi', parentEmail: 'b@x.it', parentPhone: '444', isPaid: true });
    const b = linkBookingToMember(booking({ parentName: '', parentEmail: 'mio@x.it' }), cand);
    assert.equal(b.memberId, 'm-2');
    assert.equal(b.parentName, 'Bea Rossi');
    assert.equal(b.parentEmail, 'mio@x.it');
    assert.equal(b.parentPhone, '444');
    assert.equal(b.annualCardValid, true);
    assert.equal(linkBookingToMember(booking(), member({ isPaid: false })).annualCardValid, false);
  });
});
