import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { AssociationProfile, Member } from '../types';
import {
  cardStatus,
  renewalExpiry,
  renewalFormFor,
  renewalTransaction,
  renewedMember,
  validateRenewal,
  withRenewalIssueDate,
} from './renewal';
import { membersNeedingRenewal } from './registry';

const profile = {
  affiliation: 'Affiliata CSEN',
  cardTypes: [{ id: 'Gold', label: 'Gold', defaultPrice: 25 }],
} as unknown as AssociationProfile;

const anna: Member = {
  id: 'm0',
  childName: 'Anna Rossi',
  birthDate: '',
  birthPlace: '',
  group: '6-11',
  childFiscalCode: '',
  childAddress: '',
  parentName: '',
  parentFiscalCode: '',
  parentPhone: '',
  parentEmail: '',
  membershipCardNumber: '26X1',
  isPaid: true,
  cardIssueDate: '2026-01-10',
  expiryDate: '31/12/2026',
  cardValidityType: 'solare',
  insuranceType: 'Gold',
  photoConsent: true,
  allergies: '',
  notesConditions: '',
  formSignedAndArchived: false,
  confirmationEmailSent: true,
  cardHistory: [
    {
      id: 'h0',
      cardNumber: '25X9',
      issueDate: '2025-01-10',
      expiryDate: '31/12/2025',
      validityType: 'solare',
      insuranceType: 'Gold',
    },
  ],
};

test('il rinnovo parte da oggi, con la quota della copertura e la Tessera 365 se possibile', () => {
  const oct = renewalFormFor(anna, profile, '2026-10-05');
  assert.equal(oct.issueDate, '2026-10-05');
  assert.equal(oct.validity, 'tessera_365');
  assert.equal(oct.cardNumber, '');
  assert.equal(oct.insurance, 'Gold');
  assert.equal(oct.amount, '25');
  assert.equal(oct.isPaid, true);
  assert.equal(oct.recordCash, true);
  assert.equal(oct.cashDate, '2026-10-05');
  assert.equal(renewalExpiry(oct), '05/10/2027');
  const march = renewalFormFor(anna, profile, '2026-03-10');
  assert.equal(march.validity, 'solare');
  assert.equal(renewalExpiry(march), '31/12/2026');
});

test('cambiando la data la Tessera 365 torna solare se non è più possibile', () => {
  const v = withRenewalIssueDate(renewalFormFor(anna, profile, '2026-10-05'), '2027-03-01');
  assert.equal(v.validity, 'solare');
  assert.equal(v.issueDate, '2027-03-01');
  assert.equal(renewalExpiry(v), '31/12/2027');
});

test('controlli: data obbligatoria; quota valida solo se pagata e da registrare', () => {
  const v = renewalFormFor(anna, profile, '2026-10-05');
  assert.deepEqual(validateRenewal(v), {});
  assert.equal(validateRenewal({ ...v, issueDate: '' }).issueDate, 'members.renew.errors.issueDate');
  assert.equal(validateRenewal({ ...v, amount: 'abc' }).amount, 'members.editor.errors.amount');
  assert.deepEqual(validateRenewal({ ...v, amount: 'abc', recordCash: false }), {});
  assert.deepEqual(validateRenewal({ ...v, amount: '12,50' }), {});
});

test('rinnovo: la tessera precedente va nello storico, numero vuoto → "In emissione" dell\'ente', () => {
  const v = { ...renewalFormFor(anna, profile, '2026-10-05'), isPaid: false };
  const m = renewedMember(anna, v, profile, 'h1');
  assert.equal(m.id, 'm0');
  assert.equal(m.membershipCardNumber, 'In emissione CSEN');
  assert.equal(m.cardIssueDate, '2026-10-05');
  assert.equal(m.cardValidityType, 'tessera_365');
  assert.equal(m.expiryDate, '05/10/2027');
  assert.equal(m.isPaid, false);
  assert.equal(m.confirmationEmailSent, false);
  assert.deepEqual(m.cardHistory?.[0], {
    id: 'h1',
    cardNumber: '26X1',
    issueDate: '2026-01-10',
    expiryDate: '31/12/2026',
    validityType: 'solare',
    insuranceType: 'Gold',
  });
  assert.equal(m.cardHistory?.length, 2);
  const withNumber = renewedMember(anna, { ...v, cardNumber: ' 27X5 ' }, profile, 'h1');
  assert.equal(withNumber.membershipCardNumber, '27X5');
});

test('senza numero di tessera precedente lo storico non cambia', () => {
  const noCard = { ...anna, membershipCardNumber: '', cardIssueDate: undefined, expiryDate: '' };
  const m = renewedMember(noCard, renewalFormFor(noCard, profile, '2026-03-10'), profile, 'h1');
  assert.deepEqual(m.cardHistory, anna.cardHistory);
  const missingFields = {
    ...anna,
    cardIssueDate: undefined,
    expiryDate: '',
    cardValidityType: undefined,
    cardHistory: undefined,
  };
  const h = renewedMember(missingFields, renewalFormFor(missingFields, profile, '2026-03-10'), profile, 'h1')
    .cardHistory?.[0];
  assert.equal(h?.issueDate, 'Storico');
  assert.equal(h?.expiryDate, '-');
  assert.equal(h?.validityType, 'solare');
});

test('incasso del rinnovo: solo se pagata, scelto e con quota maggiore di zero', () => {
  const v = { ...renewalFormFor(anna, profile, '2026-10-05'), amount: '12,50', method: 'Contanti' as const };
  assert.deepEqual(renewalTransaction(v, anna), {
    date: '2026-10-05',
    category: 'Tessere',
    income: 12.5,
    expense: null,
    method: 'Contanti',
    memberId: 'm0',
    relatedMemberName: 'Anna Rossi',
    description: 'Rinnovo Tessera 365 (Gold) - Anna Rossi',
  });
  assert.equal(renewalTransaction({ ...v, amount: '0' }, anna), null);
  assert.equal(renewalTransaction({ ...v, isPaid: false }, anna), null);
  assert.equal(renewalTransaction({ ...v, recordCash: false }, anna), null);
  const solar = withRenewalIssueDate(v, '2027-03-01');
  assert.match(renewalTransaction(solar, anna)?.description ?? '', /^Rinnovo Tessera Annuale \(Gold\)/);
});

test("stato della tessera, nell'ordine: senza tessera, scaduta, da pagare, senza scadenza, in scadenza, attiva", () => {
  const ref = new Date(2026, 11, 1); // 1 dicembre 2026
  assert.deepEqual(cardStatus({ ...anna, membershipCardNumber: '' }, ref), { kind: 'missing' });
  assert.deepEqual(cardStatus({ ...anna, membershipCardNumber: 'In attesa' }, ref), { kind: 'missing' });
  assert.deepEqual(cardStatus({ ...anna, membershipCardNumber: 'Da assegnare' }, ref), { kind: 'missing' });
  assert.deepEqual(cardStatus({ ...anna, membershipCardNumber: 'Da mandare' }, ref), { kind: 'missing' });
  assert.deepEqual(cardStatus({ ...anna, expiryDate: '30/11/2026' }, ref), { kind: 'expired', days: -1 });
  assert.deepEqual(cardStatus({ ...anna, isPaid: false, expiryDate: '30/11/2026' }, ref), {
    kind: 'expired',
    days: -1,
  });
  assert.deepEqual(cardStatus({ ...anna, isPaid: false }, ref), { kind: 'unpaid' });
  assert.deepEqual(cardStatus({ ...anna, expiryDate: '' }, ref), { kind: 'noExpiry' });
  assert.deepEqual(cardStatus(anna, ref), { kind: 'expiring', days: 30 });
  assert.deepEqual(cardStatus({ ...anna, expiryDate: '30/01/2027' }, ref), { kind: 'expiring', days: 60 });
  assert.deepEqual(cardStatus({ ...anna, expiryDate: '31/01/2027' }, ref), { kind: 'active', days: 61 });
  assert.deepEqual(cardStatus({ ...anna, membershipCardNumber: 'In emissione CSEN', expiryDate: '31/01/2027' }, ref), {
    kind: 'active',
    days: 61,
  });
});

test('"da rinnovare" = ogni stato diverso da "attiva" (come prima)', () => {
  const ref = new Date(2026, 11, 1);
  const list = [
    anna,
    { ...anna, id: 'a', expiryDate: '31/01/2027' },
    { ...anna, id: 'b', membershipCardNumber: '' },
    { ...anna, id: 'c', isPaid: false, expiryDate: '31/01/2027' },
  ];
  assert.deepEqual(
    membersNeedingRenewal(list, ref).map((m) => m.id),
    list.filter((m) => cardStatus(m, ref).kind !== 'active').map((m) => m.id),
  );
});
