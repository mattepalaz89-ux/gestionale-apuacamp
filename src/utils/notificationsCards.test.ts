import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { CashTransaction, EventBooking, EventItem, Member, StaffMember } from '../types';
import { generateSystemNotifications } from './notifications';

// Patch C-1: gli avvisi «tessere» di Oggi seguono la regola delle tessere da saldare.
const ref = new Date(2026, 11, 1); // 1 dicembre 2026

const member = (over: Partial<Member>): Member =>
  ({
    id: 'm1',
    childName: 'Carlo Scaduto',
    parentName: 'Mario Scaduto',
    membershipCardNumber: '25X3',
    isPaid: true,
    expiryDate: '2026-09-30',
    insuranceType: 'Gold',
    formSignedAndArchived: true,
    ...over,
  }) as Member;
const event = (over: Partial<EventItem>): EventItem =>
  ({
    id: 'e1',
    name: 'Campo estivo',
    category: 'campo',
    date: '2026-07-10',
    endDate: '2026-07-20',
    location: '',
    memberPrice: 0,
    nonMemberPrice: 0,
    status: 'aperto',
    ...over,
  }) as EventItem;
const booking = (over: Partial<EventBooking>): EventBooking =>
  ({
    id: 'b1',
    eventId: 'e1',
    eventName: 'Campo estivo',
    memberId: 'm1',
    childName: 'Carlo Scaduto',
    confirmed: true,
    balanceAmount: 0,
    isBalancePaid: true,
    ...over,
  }) as EventBooking;

const cardAlerts = (
  members: Member[],
  bookings: EventBooking[],
  events: EventItem[],
  staff: StaffMember[] = [],
  txs: CashTransaction[] = [],
) =>
  generateSystemNotifications(
    members,
    bookings,
    events,
    [],
    [],
    [],
    ref,
    [],
    txs,
    [],
    undefined,
    [],
    [],
    'strict',
    staff,
  )
    .filter((n) => n.id.startsWith('notif-unpaid-') || n.id.startsWith('notif-expiring-'))
    .map((n) => n.id);

test('evento concluso con la tessera allora valida: nessun avviso anche se oggi è scaduta', () => {
  assert.deepEqual(cardAlerts([member({})], [booking({})], [event({})]), []);
});

test('evento concluso con la tessera già scaduta: avviso, va rimediato', () => {
  assert.deepEqual(cardAlerts([member({ expiryDate: '2026-06-30' })], [booking({})], [event({})]), [
    'notif-expiring-m1',
  ]);
});

test('evento non concluso e tessera scaduta: avviso', () => {
  assert.deepEqual(cardAlerts([member({})], [booking({})], [event({ date: '2026-12-20', endDate: '' })]), [
    'notif-expiring-m1',
  ]);
});

test('evento non concluso e quota non pagata: avviso «da regolarizzare»', () => {
  assert.deepEqual(
    cardAlerts(
      [member({ isPaid: false, expiryDate: '2027-09-30' })],
      [booking({})],
      [event({ date: '2026-12-20', endDate: '' })],
    ),
    ['notif-unpaid-m1'],
  );
});

test('tessera in scadenza entro 30 giorni: avviso solo con un evento non concluso', () => {
  const soon = member({ expiryDate: '2026-12-20' });
  assert.deepEqual(cardAlerts([soon], [booking({})], [event({})]), []);
  assert.deepEqual(cardAlerts([soon], [booking({})], [event({ date: '2026-12-27', endDate: '' })]), [
    'notif-expiring-m1',
  ]);
});

test('staff di un evento non concluso con tessera scaduta: avviso', () => {
  const staff: StaffMember[] = [{ id: 's1', name: 'Carlo Scaduto', role: 'Educatore' }];
  const tx = {
    id: 't1',
    date: '2026-11-20',
    category: 'Staff',
    income: null,
    expense: 50,
    method: 'Bonifico',
    description: '',
    staffId: 's1',
    relatedEventId: 'e1',
  } as CashTransaction;
  assert.deepEqual(cardAlerts([member({})], [], [event({ date: '2026-12-20', endDate: '' })], staff, [tx]), [
    'notif-expiring-m1',
  ]);
});

test('date negli avvisi come 30/06/2026, non 2026-06-30', () => {
  const n = generateSystemNotifications(
    [member({ expiryDate: '2026-06-30' })],
    [booking({})],
    [event({})],
    [],
    [],
    [],
    ref,
  ).find((x) => x.id === 'notif-expiring-m1');
  assert.ok(n);
  assert.match(n.description, /scade il 30\/06\/2026/);
  assert.equal(n.date, '30/06/2026');
  assert.doesNotMatch(`${n.title} ${n.description} ${n.date}`, /2026-06-30/);
});
