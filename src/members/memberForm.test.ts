import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Member } from '../types';
import {
  memberFormFrom,
  memberFromForm,
  newMemberForm,
  newMemberTransaction,
  validateMemberForm,
  withAdult,
  withIssueDate,
  withValidity,
} from './memberForm';

const MARCH = '2026-03-10';

const anna: Member = {
  id: 'm0',
  isMinor: true,
  childName: 'Anna Rossi',
  birthDate: '01/01/2016',
  birthPlace: 'Massa',
  group: '6-11',
  childFiscalCode: 'RSSNNA16A41F023X',
  childAddress: 'Via Roma 1',
  parentName: 'Paola Rossi',
  parentFiscalCode: 'RSSPLA80A41F023X',
  parentPhone: '333987654',
  parentEmail: 'g@example.com',
  membershipCardNumber: '26X1',
  isPaid: false,
  cardIssueDate: '2026-03-01',
  expiryDate: '31/12/2026',
  cardValidityType: 'tessera_365',
  insuranceType: 'Gold',
  photoConsent: true,
  allergies: 'Arachidi',
  notesConditions: '',
  formSignedAndArchived: false,
  signedFormEmailSent: true,
  signedFormSentAt: '01/02/2026',
  voucherBalance: 15,
  needsLevelUp: true,
  cardHistory: [
    {
      id: 'h1',
      cardNumber: '25X9',
      issueDate: '2025-01-10',
      expiryDate: '31/12/2025',
      validityType: 'solare',
      insuranceType: 'Gold',
    },
  ],
};

test('il nuovo socio parte da un modulo vuoto con i valori di oggi', () => {
  const v = newMemberForm(MARCH);
  assert.equal(v.isAdult, false);
  assert.equal(v.childName, '');
  assert.equal(v.group, '6-11');
  assert.equal(v.isPaid, true);
  assert.equal(v.photoConsent, true);
  assert.equal(v.validity, 'solare');
  assert.equal(v.issueDate, MARCH);
  assert.equal(v.expiryDate, '31/12/2026');
  assert.equal(v.cashAmount, '20');
  assert.equal(v.recordCash, false);
  assert.equal(v.cashDate, MARCH);
  assert.equal('voucherBalance' in v, false, 'pacchetto E-2: il buono non si scrive più nella scheda');
});

test('la modifica parte dai dati del socio', () => {
  const v = memberFormFrom(anna, MARCH);
  assert.equal(v.childName, 'Anna Rossi');
  assert.equal(v.parentFiscalCode, 'RSSPLA80A41F023X');
  assert.equal(v.cardNumber, '26X1');
  assert.equal(v.signedFormEmailSent, true);
  assert.equal(memberFormFrom({ ...anna, isMinor: false }, MARCH).isAdult, true);
});

test('data di emissione e formula ricalcolano la scadenza', () => {
  const v365 = { ...newMemberForm(MARCH), validity: 'tessera_365' as const };
  const march = withIssueDate(v365, '2026-03-15');
  assert.equal(march.validity, 'solare');
  assert.equal(march.expiryDate, '31/12/2026');
  const october = withValidity(withIssueDate(newMemberForm(MARCH), '2026-10-01'), 'tessera_365', MARCH);
  assert.equal(october.expiryDate, '01/10/2027');
  const noIssue = withValidity({ ...memberFormFrom(anna, MARCH), issueDate: '' }, 'solare', MARCH);
  assert.equal(noIssue.issueDate, MARCH);
  assert.equal(noIssue.expiryDate, '31/12/2026');
});

test('socio adulto: gruppo Adulti; togliendolo il nuovo torna 6-11, la modifica lascia il gruppo', () => {
  const v = newMemberForm(MARCH);
  assert.equal(withAdult(v, true, true).group, 'Adulti');
  assert.equal(withAdult(withAdult(v, true, true), false, true).group, '6-11');
  const edit = { ...memberFormFrom(anna, MARCH), group: 'Adulti', isAdult: true };
  assert.equal(withAdult(edit, false, false).group, 'Adulti');
  assert.equal(withAdult(edit, false, false).isAdult, false);
});

test('controlli: nome obbligatorio, importi numerici e non negativi', () => {
  const v = newMemberForm(MARCH);
  assert.equal(validateMemberForm({ ...v, childName: '  ' }, true).childName, 'members.editor.errors.childName');
  const named = { ...v, childName: 'Anna' };
  assert.deepEqual(validateMemberForm(named, true), {});
  assert.equal(
    validateMemberForm({ ...named, recordCash: true, cashAmount: 'abc' }, true).cashAmount,
    'members.editor.errors.amount',
  );
  assert.deepEqual(validateMemberForm({ ...named, recordCash: false, cashAmount: 'abc' }, true), {});
  assert.deepEqual(validateMemberForm({ ...named, recordCash: true, isPaid: false, cashAmount: 'abc' }, true), {});
  assert.deepEqual(validateMemberForm({ ...named, recordCash: true, cashAmount: '' }, false), {});
});

test('nuovo adulto senza genitore: il genitore è il socio; formula 365 solo se possibile; scadenza calcolata', () => {
  const v = {
    ...withAdult(newMemberForm(MARCH), true, true),
    childName: ' Bruno Adulto ',
    childFiscalCode: 'brnadl90',
    validity: 'tessera_365' as const,
    expiryDate: '',
  };
  const m = memberFromForm(v, undefined, MARCH);
  assert.equal(m.isMinor, false);
  assert.equal(m.childName, 'Bruno Adulto');
  assert.equal(m.childFiscalCode, 'BRNADL90');
  assert.equal(m.parentName, 'Bruno Adulto');
  assert.equal(m.parentFiscalCode, 'BRNADL90');
  assert.equal(m.cardValidityType, 'solare');
  assert.equal(m.expiryDate, '31/12/2026');
  assert.equal('voucherBalance' in m, false);
  assert.equal(m.cardIssueDate, MARCH);
});

test('mail per la firma: spuntata segna la data di invio, tolta la cancella', () => {
  const v = { ...newMemberForm('2026-03-05'), childName: 'Anna', signedFormEmailSent: true };
  assert.equal(memberFromForm(v, undefined, '2026-03-05').signedFormSentAt, '05/03/2026');
  assert.equal(memberFromForm({ ...v, signedFormEmailSent: false }, undefined, MARCH).signedFormSentAt, undefined);
  assert.equal(memberFromForm(memberFormFrom(anna, MARCH), anna, MARCH).signedFormSentAt, '01/02/2026');
});

test('la modifica conserva storico, altri campi e la formula com’era', () => {
  const m = memberFromForm({ ...memberFormFrom(anna, MARCH), parentPhone: '3400000000' }, anna, MARCH);
  assert.equal(m.parentPhone, '3400000000');
  assert.deepEqual(m.cardHistory, anna.cardHistory);
  assert.equal(m.needsLevelUp, true);
  assert.equal(m.cardValidityType, 'tessera_365');
  assert.equal(m.expiryDate, '31/12/2026');
  assert.equal('id' in m, false);
});

test('incasso della tessera del nuovo socio: solo se pagata, scelto e con quota maggiore di zero', () => {
  const v = {
    ...newMemberForm(MARCH),
    childName: 'Anna Rossi',
    recordCash: true,
    cashAmount: '25',
    method: 'Contanti' as const,
  };
  assert.deepEqual(newMemberTransaction(v, 'm9'), {
    date: MARCH,
    category: 'Tessere',
    income: 25,
    expense: null,
    method: 'Contanti',
    memberId: 'm9',
    relatedMemberName: 'Anna Rossi',
    description: 'Nuova Tessera Annuale (Gold) - Anna Rossi',
  });
  assert.equal(newMemberTransaction({ ...v, cashAmount: '0' }, 'm9'), null);
  assert.equal(newMemberTransaction({ ...v, isPaid: false }, 'm9'), null);
  assert.equal(newMemberTransaction({ ...v, recordCash: false }, 'm9'), null);
  const v365 = withValidity(withIssueDate({ ...v }, '2026-10-01'), 'tessera_365', MARCH);
  assert.match(newMemberTransaction(v365, undefined)?.description ?? '', /^Nuova Tessera 365 \(Gold\)/);
});

test('pacchetto E-2: salvando un socio il vecchio «Buono spesa» non resta nella scheda', () => {
  const m = memberFromForm(memberFormFrom(anna, MARCH), anna, MARCH);
  assert.equal('voucherBalance' in m, false);
  assert.equal('voucherNotes' in m, false);
});
