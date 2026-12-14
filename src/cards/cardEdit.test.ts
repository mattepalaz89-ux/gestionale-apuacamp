import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { AssociationProfile, Member } from '../types';
import {
  cardEditFormFor,
  cardEditTransaction,
  editedCard,
  validateCardEdit,
  withCardIssueDate,
  withCardValidity,
} from './cardEdit';

const profile = {
  affiliation: 'Affiliata CSEN',
  cardTypes: [{ id: 'Gold', label: 'Gold', defaultPrice: 25 }],
} as unknown as AssociationProfile;

const carlo: Member = {
  id: 'm3',
  childName: 'Carlo Scaduto',
  birthDate: '',
  birthPlace: '',
  group: '6-11',
  childFiscalCode: '',
  childAddress: '',
  parentName: '',
  parentFiscalCode: '',
  parentPhone: '',
  parentEmail: '',
  membershipCardNumber: '25X3',
  isPaid: false,
  cardIssueDate: '2025-10-05',
  expiryDate: '05/10/2026',
  cardValidityType: 'tessera_365',
  insuranceType: 'Gold',
  photoConsent: true,
  allergies: '',
  notesConditions: '',
  formSignedAndArchived: false,
  confirmationEmailSent: true,
  cardHistory: [
    {
      id: 'h0',
      cardNumber: '24X1',
      issueDate: '2024-01-10',
      expiryDate: '31/12/2024',
      validityType: 'solare',
      insuranceType: 'Gold',
    },
  ],
};

test('si parte dalla tessera com’è, con incasso spento e la quota della copertura', () => {
  const v = cardEditFormFor(carlo, profile, '2026-12-14');
  assert.deepEqual(v, {
    cardNumber: '25X3',
    insurance: 'Gold',
    validity: 'tessera_365',
    issueDate: '2025-10-05',
    expiryDate: '05/10/2026',
    isPaid: false,
    archivePrevious: false,
    recordCash: false,
    amount: '25',
    method: 'Bonifico',
    cashDate: '2026-12-14',
  });
});

test('senza data di emissione parte da oggi; la 365 solo se l’emissione la permette; scadenza calcolata se manca', () => {
  const v = cardEditFormFor(
    { ...carlo, cardIssueDate: '', expiryDate: '', membershipCardNumber: '' },
    profile,
    '2027-03-01',
  );
  assert.equal(v.issueDate, '2027-03-01');
  assert.equal(v.validity, 'solare');
  assert.equal(v.expiryDate, '31/12/2027');
  assert.equal(v.cardNumber, '');
});

test('cambiando data o formula la scadenza si ricalcola', () => {
  const v = cardEditFormFor(carlo, profile, '2026-12-14');
  const march = withCardIssueDate(v, '2027-03-01');
  assert.equal(march.validity, 'solare');
  assert.equal(march.expiryDate, '31/12/2027');
  const sept = withCardValidity(withCardIssueDate(v, '2026-09-15'), 'tessera_365');
  assert.equal(sept.expiryDate, '15/09/2027');
  assert.equal(withCardValidity(sept, 'solare').expiryDate, '31/12/2026');
});

test('salvando: scadenza scritta a mano resta, vuota si calcola; storico solo se scelto; numero vuoto «In emissione»', () => {
  const v = cardEditFormFor(carlo, profile, '2026-12-14');
  const kept = editedCard(carlo, { ...v, expiryDate: ' 30/06/2027 ', isPaid: true }, profile, 'h1');
  assert.equal(kept.expiryDate, '30/06/2027');
  assert.equal(kept.isPaid, true);
  assert.equal(kept.cardHistory?.length, 1);
  assert.equal(kept.confirmationEmailSent, true);

  const computed = editedCard(carlo, { ...v, expiryDate: '' }, profile, 'h1');
  assert.equal(computed.expiryDate, '05/10/2026');

  const archived = editedCard(carlo, { ...v, archivePrevious: true, cardNumber: ' 26X3 ' }, profile, 'h1');
  assert.equal(archived.membershipCardNumber, '26X3');
  assert.deepEqual(archived.cardHistory?.[0], {
    id: 'h1',
    cardNumber: '25X3',
    issueDate: '2025-10-05',
    expiryDate: '05/10/2026',
    validityType: 'tessera_365',
    insuranceType: 'Gold',
  });
  assert.equal(archived.cardHistory?.length, 2);

  const noNumber = editedCard(
    { ...carlo, membershipCardNumber: '' },
    { ...v, cardNumber: '  ', archivePrevious: true },
    profile,
    'h1',
  );
  assert.equal(noNumber.membershipCardNumber, 'In emissione CSEN');
  assert.equal(noNumber.cardHistory?.length, 1);

  // La 365 scelta con un'emissione di marzo si salva solare.
  const march = editedCard(
    carlo,
    { ...v, issueDate: '2027-03-01', validity: 'tessera_365', expiryDate: '' },
    profile,
    'h1',
  );
  assert.equal(march.cardValidityType, 'solare');
  assert.equal(march.expiryDate, '31/12/2027');
});

test('movimento in cassa solo se pagata, scelto e quota > 0, con la causale di prima', () => {
  const v = {
    ...cardEditFormFor(carlo, profile, '2026-12-14'),
    isPaid: true,
    recordCash: true,
    amount: '12,50',
    method: 'Contanti' as const,
  };
  assert.deepEqual(cardEditTransaction(v, carlo, profile), {
    date: '2026-12-14',
    category: 'Tessere',
    income: 12.5,
    expense: null,
    method: 'Contanti',
    memberId: 'm3',
    relatedMemberName: 'Carlo Scaduto',
    description: 'Quota Tessera Gold (Tessera 365) - Carlo Scaduto',
  });
  assert.equal(cardEditTransaction({ ...v, recordCash: false }, carlo, profile), null);
  assert.equal(cardEditTransaction({ ...v, isPaid: false }, carlo, profile), null);
  assert.equal(cardEditTransaction({ ...v, amount: '0' }, carlo, profile), null);
  assert.match(cardEditTransaction({ ...v, issueDate: '2027-03-01' }, carlo, profile)?.description ?? '', /\(Solare\)/);
});

test('controlli: data obbligatoria; quota valida solo se pagata e da registrare', () => {
  const v = cardEditFormFor(carlo, profile, '2026-12-14');
  assert.deepEqual(validateCardEdit(v), {});
  assert.deepEqual(validateCardEdit({ ...v, issueDate: '' }), { issueDate: 'members.renew.errors.issueDate' });
  assert.deepEqual(validateCardEdit({ ...v, amount: 'abc' }), {});
  assert.deepEqual(validateCardEdit({ ...v, amount: 'abc', isPaid: true, recordCash: true }), {
    amount: 'members.editor.errors.amount',
  });
});

test('scadenza salvata come 2027-09-10: nel campo si vede 10/09/2027 (patch C-1)', () => {
  const v = cardEditFormFor({ ...carlo, expiryDate: '2027-09-10' }, profile, '2027-03-01');
  assert.equal(v.expiryDate, '10/09/2027');
});
