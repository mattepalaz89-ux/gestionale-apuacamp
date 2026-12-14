import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { AssociationProfile, CashTransaction, EventBooking, EventItem, Member, StaffMember } from '../types';
import { DEFAULT_MEMBER_SORT } from '../members/registry';
import { cardStatus } from '../members/renewal';
import {
  NO_CARDS_FILTERS,
  cardsStats,
  cardsToSettle,
  enrolledBookings,
  eventEnded,
  filterCards,
  settleEvents,
  type CardsFilters,
  type SettleContext,
} from './cardsRegistry';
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

const event = (over: Partial<EventItem>): EventItem =>
  ({ id: 'e1', name: 'Campo estivo', category: 'campo', date: '2026-12-20', location: '', memberPrice: 0, nonMemberPrice: 0, status: 'aperto', ...over }) as EventItem;
// Il campo estivo e la gita non sono ancora conclusi (1 dicembre 2026).
const ctx: SettleContext = { bookings, events: [event({}), event({ id: 'e2', name: 'Gita' })], staff: [], transactions: [] };
const noCtx: SettleContext = { bookings: [], events: [], staff: [], transactions: [] };

const ids = (list: Member[]) => list.map((m) => m.id);
const run = (f: Partial<CardsFilters>) =>
  ids(filterCards(members, ctx, { ...NO_CARDS_FILTERS, ...f }, DEFAULT_MEMBER_SORT, ref));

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
  assert.deepEqual(cardsStats(members, ctx, ref), {
    active: 2,
    total: 4,
    tessera365: 1,
    enrolledToRenew: 1,
    inactive: 1,
  });
  // Senza scadenza ma con numero e quota pagata: "in regola", come prima.
  assert.equal(cardsStats([{ ...base, expiryDate: '' }], noCtx, ref).active, 1);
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
    ids(filterCards([noNumberExpired, unpaid], noCtx, { ...NO_CARDS_FILTERS, status }, DEFAULT_MEMBER_SORT, ref));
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
  assert.equal(cardsStats([{ ...base, membershipCardNumber: 'da mandare' }], noCtx, ref).active, 0);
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

// Tessere da saldare (patch C-1): scaduta / senza numero / da pagare E legata a un evento non concluso,
// oppure a un evento concluso durante il quale la tessera non era valida.
const evIds = (list: EventItem[]) => list.map((e) => e.id);
const carlo = expiredEnrolled; // tessera scaduta il 31/12/2025
const withEvent = (ev: Partial<EventItem>, extra: Partial<SettleContext> = {}): SettleContext => ({
  bookings: [booking({ id: 'bx', eventId: ev.id || 'e1', childName: 'Carlo Scaduto' })],
  events: [event(ev)],
  staff: [],
  transactions: [],
  ...extra,
});

test('evento concluso: per data anche se lo stato è rimasto «aperto»', () => {
  assert.equal(eventEnded(event({ date: '2026-11-30' }), ref), true);
  assert.equal(eventEnded(event({ date: '2026-11-28', endDate: '2026-12-01' }), ref), false);
  assert.equal(eventEnded(event({ date: '2026-12-20', status: 'concluso' }), ref), true);
  assert.equal(eventEnded(event({ date: '2026-12-20' }), ref), false);
});

test('da saldare: evento non concluso e tessera scaduta', () => {
  assert.deepEqual(evIds(settleEvents(carlo, withEvent({}), ref)), ['e1']);
});

test('non da saldare: tessera valida oggi, anche se iscritto', () => {
  assert.deepEqual(settleEvents(active, { ...withEvent({}), bookings: [booking({ memberId: 'm0', childName: 'Anna Rossi' })] }, ref), []);
});

test('evento concluso: conta solo se durante l’evento la tessera non era valida', () => {
  // Tessera scaduta il 31/12/2025: un evento finito nel 2025 era coperto, uno del 2026 no.
  assert.deepEqual(settleEvents(carlo, withEvent({ date: '2025-07-10', endDate: '2025-07-20' }), ref), []);
  assert.deepEqual(evIds(settleEvents(carlo, withEvent({ date: '2026-07-10', endDate: '2026-07-20' }), ref)), ['e1']);
  // Scade durante l'evento: per una parte non era coperto.
  assert.deepEqual(evIds(settleEvents(carlo, withEvent({ date: '2025-12-30', endDate: '2026-01-02' }), ref)), ['e1']);
});

test('evento annullato non conta', () => {
  assert.deepEqual(settleEvents(carlo, withEvent({ status: 'annullato' }), ref), []);
});

test('iscrizione non confermata non conta', () => {
  const c = withEvent({});
  c.bookings = [booking({ childName: 'Carlo Scaduto', confirmed: false })];
  assert.deepEqual(settleEvents(carlo, c, ref), []);
});

test('staff di un evento: compenso registrato con quell’evento, stesso nome del socio', () => {
  const staff: StaffMember[] = [{ id: 's1', name: ' carlo scaduto ', role: 'Educatore' }];
  const tx = { id: 't1', date: '2026-11-20', category: 'Staff', income: null, expense: 50, method: 'Bonifico', description: '', staffId: 's1', relatedEventId: 'e1' } as CashTransaction;
  const c: SettleContext = { bookings: [], events: [event({})], staff, transactions: [tx] };
  assert.deepEqual(evIds(settleEvents(carlo, c, ref)), ['e1']);
  // Compenso per un altro evento: non lega Carlo al campo estivo.
  assert.deepEqual(settleEvents(carlo, { ...c, transactions: [{ ...tx, relatedEventId: 'altro' }] }, ref), []);
});

test('scaduti senza eventi non sono da saldare; elenco dei soci da saldare', () => {
  const lonely: Member = { ...carlo, id: 'z', childName: 'Zeno Solo' };
  assert.deepEqual(ids(cardsToSettle([carlo, lonely, active], withEvent({}), ref)), ['m2']);
});
