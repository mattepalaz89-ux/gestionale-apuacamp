import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { AssociationProfile, EventBooking, Member } from '../types';
import { DEFAULT_MEMBER_SORT } from '../members/registry';
import { cardStatus } from '../members/renewal';
import { NO_CARDS_FILTERS, cardsStats, enrolledBookings, filterCards, type CardsFilters } from './cardsRegistry';
import { ageGroupOptions, cardTypeOptions } from '../members/options';

const ref = new Date(2026, 11, 1); // 1 dicembre 2026

const base: Member = {
  id: 'm0',
  childName: 'Anna Rossi',
  birthDate: '',
  birthPlace: '',
  group: '6-11',
  childFiscalCode: '',
  childAddress: '',
  parentName: 'Paola Rossi',
  parentFiscalCode: '',
  parentPhone: '',
  parentEmail: '',
  membershipCardNumber: '26X1',
  isPaid: true,
  cardIssueDate: '2026-01-10',
  expiryDate: '31/12/2027',
  cardValidityType: 'solare',
  insuranceType: 'Gold',
  photoConsent: true,
  allergies: '',
  notesConditions: '',
  formSignedAndArchived: false,
  confirmationEmailSent: true,
};

const active = base;
const t365: Member = {
  ...base,
  id: 'm1',
  childName: 'Bruno Verdi',
  cardValidityType: 'tessera_365',
  insuranceType: 'Base',
};
const expiredEnrolled: Member = {
  ...base,
  id: 'm2',
  childName: 'Carlo Scaduto',
  parentName: 'Mario Scaduto',
  membershipCardNumber: '25X3',
  expiryDate: '31/12/2025',
};
const missing: Member = { ...base, id: 'm3', childName: 'Dario Nuovo', membershipCardNumber: '' };
const members = [active, t365, expiredEnrolled, missing];

const booking = (over: Partial<EventBooking>): EventBooking =>
  ({ id: 'b', eventId: 'e1', eventName: 'Campo estivo', childName: '', confirmed: true, ...over }) as EventBooking;
// Carlo è iscritto solo per nome (con spazi e maiuscole diverse); Anna per id ma non confermata.
const bookings = [
  booking({ id: 'b1', childName: '  carlo scaduto ' }),
  booking({ id: 'b2', memberId: 'm0', childName: 'Anna', confirmed: false }),
  booking({ id: 'b3', memberId: 'm1', childName: 'Altro nome', eventName: 'Gita' }),
];

const ids = (list: Member[]) => list.map((m) => m.id);
const run = (f: Partial<CardsFilters>) =>
  ids(filterCards(members, bookings, { ...NO_CARDS_FILTERS, ...f }, DEFAULT_MEMBER_SORT, ref));

test('iscritti alle attività: iscrizioni confermate, per id o per stesso nome', () => {
  assert.deepEqual(
    enrolledBookings(expiredEnrolled, bookings).map((b) => b.id),
    ['b1'],
  );
  assert.deepEqual(enrolledBookings(active, bookings), []);
  assert.deepEqual(
    enrolledBookings(t365, bookings).map((b) => b.id),
    ['b3'],
  );
});

test('numeri in alto con le regole di prima', () => {
  assert.deepEqual(cardsStats(members, bookings, ref), {
    active: 2,
    total: 4,
    tessera365: 1,
    enrolledToRenew: 1,
    inactive: 1,
  });
  // Senza scadenza ma con numero e quota pagata: "in regola", come prima.
  assert.equal(cardsStats([{ ...base, expiryDate: '' }], [], ref).active, 1);
});

test('filtri di stato', () => {
  assert.deepEqual(run({}), ['m0', 'm1', 'm2', 'm3']);
  assert.deepEqual(run({ status: 'active' }), ['m0', 'm1']);
  assert.deepEqual(run({ status: 'enrolledToRenew' }), ['m2']);
  assert.deepEqual(run({ status: 'expired' }), ['m2']);
  assert.deepEqual(run({ status: 'unpaidOrMissing' }), ['m3']);
  assert.deepEqual(run({ status: 'tessera365' }), ['m1']);
  // "Da rinnovare" = come in Soci: ogni stato diverso da "attiva".
  assert.deepEqual(run({ status: 'toRenew' }), ids(members.filter((m) => cardStatus(m, ref).kind !== 'active')));
});

test('scaduta conta anche senza numero; quota da pagare va tra "senza numero o da pagare"', () => {
  const noNumberExpired: Member = { ...missing, id: 'x', expiryDate: '31/12/2025' };
  const unpaid: Member = { ...base, id: 'y', isPaid: false };
  const f = (status: CardsFilters['status']) =>
    ids(filterCards([noNumberExpired, unpaid], [], { ...NO_CARDS_FILTERS, status }, DEFAULT_MEMBER_SORT, ref));
  assert.deepEqual(f('expired'), ['x']);
  assert.deepEqual(f('unpaidOrMissing'), ['y', 'x']); // ordinati per nome: Anna, Dario
});

test('ricerca su numero, socio e genitore; copertura', () => {
  assert.deepEqual(run({ search: '25x3' }), ['m2']);
  assert.deepEqual(run({ search: 'BRUNO' }), ['m1']);
  assert.deepEqual(run({ search: 'mario' }), ['m2']);
  assert.deepEqual(run({ search: '  dario ' }), ['m3']);
  assert.deepEqual(run({ coverage: 'Base' }), ['m1']);
});

test('«da mandare» non è un numero di tessera', () => {
  assert.equal(cardStatus({ ...base, membershipCardNumber: 'Da mandare all’ente' }, ref).kind, 'missing');
  assert.equal(cardsStats([{ ...base, membershipCardNumber: 'da mandare' }], [], ref).active, 0);
});

test('opzioni di copertura e fasce d’età dell’associazione (o quelle di sempre)', () => {
  const none = {} as AssociationProfile;
  assert.deepEqual(
    cardTypeOptions(none).map((o) => o.id),
    ['Gold', 'Platinum', 'Summer', 'Base'],
  );
  const own = { cardTypes: [{ id: 'Gold', label: 'Oro' }] } as unknown as AssociationProfile;
  assert.deepEqual(cardTypeOptions(own), [{ id: 'Gold', label: 'Oro' }]);
  assert.deepEqual(
    ageGroupOptions(none).map((g) => g.id),
    ['3-6', '6-11', '11-14'],
  );
  assert.deepEqual(
    ageGroupOptions({ hasAdultMembers: true } as AssociationProfile).map((g) => g.id),
    ['3-6', '6-11', '11-14', 'Adulti'],
  );
});
