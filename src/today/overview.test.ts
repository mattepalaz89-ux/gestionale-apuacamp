import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type {
  CriticalDeadlineItem,
  EventBooking,
  EventItem,
  NotificationItem,
  NotificationResolutionRecord,
  PreEventBriefing,
} from '../types';
import {
  CATEGORY_ORDER,
  addDaysIso,
  countByFilter,
  matchesFilter,
  nearestDeadlines,
  postponedRecord,
  resolvedRecord,
  todaySummary,
  upcomingEvents,
  visibleCategories,
  withRecord,
} from './overview';

// Redesign tappa 2b-4 — calcoli della pagina Oggi (NOT-01, NOT-04…08, SCA-01).

const notif = (over: Partial<NotificationItem> & Pick<NotificationItem, 'id'>): NotificationItem => ({
  type: 'warning',
  category: 'tessere',
  title: `Avviso ${over.id}`,
  description: '',
  date: '',
  ...over,
});

const booking = (over: Partial<EventBooking>): EventBooking =>
  ({
    id: 'b',
    eventId: 'e',
    childName: 'X',
    confirmed: true,
    isBalancePaid: false,
    balanceAmount: 0,
    ...over,
  }) as EventBooking;

const briefing = (id: string, date: string, days: number): PreEventBriefing => ({
  event: { id, name: `Evento ${id}`, date } as EventItem,
  daysUntilEvent: days,
  totalConfirmed: 1,
  missingOrExpiredCardList: [],
  allergiesList: [],
  specialNeedsList: [],
  noPhotoConsentList: [],
  pendingEmailsList: [],
  allParticipants: [],
});

const deadline = (id: string, daysRemaining: number, isCompleted = false): CriticalDeadlineItem =>
  ({ id, title: id, daysRemaining, isCompleted }) as CriticalDeadlineItem;

describe('filtri degli avvisi', () => {
  const manual = notif({ id: 'm', category: 'bandi_scadenze', isCustomDeadline: true });
  const list = [notif({ id: 'a', category: 'duplicati' }), notif({ id: 'b', category: 'tessere' }), manual];

  it('matchesFilter: categoria esatta, manuali anche per isCustomDeadline, Tutti e archivio', () => {
    assert.equal(matchesFilter(list[0], 'duplicati'), true);
    assert.equal(matchesFilter(list[0], 'tessere'), false);
    assert.equal(matchesFilter(manual, 'scadenze_manuali'), true);
    assert.equal(matchesFilter(manual, 'bandi_scadenze'), true);
    assert.equal(matchesFilter(list[1], 'ALL'), true);
    assert.equal(matchesFilter(list[1], 'RESOLVED_ARCHIVE'), false);
  });

  it('matchesFilter: Urgenti e Da controllare seguono il livello dell\'avviso (E-1)', () => {
    const urgent = notif({ id: 'u', type: 'urgent' });
    const info = notif({ id: 'i', type: 'info' });
    assert.equal(matchesFilter(urgent, 'URGENT'), true);
    assert.equal(matchesFilter(urgent, 'TO_CHECK'), false);
    assert.equal(matchesFilter(list[0], 'TO_CHECK'), true);
    assert.equal(matchesFilter(info, 'TO_CHECK'), true);
    assert.equal(matchesFilter(info, 'URGENT'), false);
    const counts = countByFilter([urgent, info, list[0]]);
    assert.equal(counts.URGENT, 1);
    assert.equal(counts.TO_CHECK, 2);
  });

  it('countByFilter conta un avviso manuale nella sua categoria e in Scadenze manuali', () => {
    const counts = countByFilter(list);
    assert.equal(counts.ALL, 3);
    assert.equal(counts.bandi_scadenze, 1);
    assert.equal(counts.scadenze_manuali, 1);
    assert.equal(counts.duplicati, 1);
    assert.equal(counts.staff_soglie, 0);
  });

  it('visibleCategories salta quelle a zero, tiene quella scelta, ordine fisso', () => {
    const counts = countByFilter(list);
    assert.deepEqual(visibleCategories(counts, 'ALL'), ['duplicati', 'tessere', 'bandi_scadenze', 'scadenze_manuali']);
    assert.deepEqual(visibleCategories(counts, 'staff_soglie'), [
      'duplicati',
      'tessere',
      'bandi_scadenze',
      'scadenze_manuali',
      'staff_soglie',
    ]);
    assert.equal(CATEGORY_ORDER.length, 10);
  });
});

describe('todaySummary', () => {
  it('conta urgenti e da controllare e somma i saldi delle iscrizioni confermate non pagate', () => {
    const list = [
      notif({ id: '1', type: 'urgent' }),
      notif({ id: '2', type: 'urgent' }),
      notif({ id: '3', type: 'warning' }),
      notif({ id: '4', type: 'info' }),
    ];
    const bookings = [
      booking({ id: 'p1', balanceAmount: 80 }),
      booking({ id: 'p2', balanceAmount: 40 }),
      booking({ id: 'nc', balanceAmount: 500, confirmed: false }),
      booking({ id: 'ok', balanceAmount: 300, isBalancePaid: true }),
      booking({ id: 'zero', balanceAmount: 0 }),
    ];
    assert.deepEqual(todaySummary(list, bookings), { urgent: 2, toCheck: 2, unpaidAmount: 120, unpaidBookings: 2 });
  });
});

describe('upcomingEvents', () => {
  it('scarta i passati e quelli senza data leggibile, ordina per giorni, ne tiene 3', () => {
    const list = [
      briefing('passato', '2027-01-01', -3),
      briefing('dieci', '2027-02-10', 10),
      briefing('oggi', '2027-01-31', 0),
      briefing('nodata', 'da decidere', 0),
      briefing('tre', '03/02/2027', 3),
      briefing('venti', '2027-02-20', 20),
    ];
    assert.deepEqual(
      upcomingEvents(list).map((b) => b.event.id),
      ['oggi', 'tre', 'dieci'],
    );
  });
});

describe('nearestDeadlines', () => {
  it('scarta le completate, scadute prima, ne tiene 4', () => {
    const list = [
      deadline('d30', 30),
      deadline('fatta', 1, true),
      deadline('d-2', -2),
      deadline('d5', 5),
      deadline('d0', 0),
      deadline('d90', 90),
    ];
    assert.deepEqual(
      nearestDeadlines(list).map((d) => d.id),
      ['d-2', 'd0', 'd5', 'd30'],
    );
  });
});

describe('record di risolto e rimandato', () => {
  it('resolvedRecord: nota vuota diventa "Risolto"', () => {
    assert.deepEqual(resolvedRecord('n1', 'Titolo', '  ', '2027-01-31'), {
      itemId: 'n1',
      status: 'resolved',
      note: 'Risolto',
      updatedAt: '2027-01-31',
      originalTitle: 'Titolo',
    });
    assert.equal(resolvedRecord('n1', 'Titolo', ' chiamato ', '2027-01-31').note, 'chiamato');
  });

  it('postponedRecord: nota vuota diventa "Rimandata al …"', () => {
    assert.deepEqual(postponedRecord('n1', 'Titolo', '2027-02-15', '', '2027-01-31'), {
      itemId: 'n1',
      status: 'postponed',
      note: 'Rimandata al 2027-02-15',
      postponedUntilDate: '2027-02-15',
      updatedAt: '2027-01-31',
      originalTitle: 'Titolo',
    });
  });

  it('withRecord aggiunge, sostituisce e toglie senza cambiare la mappa di partenza', () => {
    const start: Record<string, NotificationResolutionRecord> = {
      a: resolvedRecord('a', 'A', '', '2027-01-01'),
    };
    const added = withRecord(start, 'b', resolvedRecord('b', 'B', '', '2027-01-02'));
    assert.deepEqual(Object.keys(added).sort(), ['a', 'b']);
    assert.deepEqual(Object.keys(start), ['a']);
    const replaced = withRecord(added, 'a', postponedRecord('a', 'A', '2027-03-01', '', '2027-01-03'));
    assert.equal(replaced.a.status, 'postponed');
    const removed = withRecord(replaced, 'a', undefined);
    assert.deepEqual(Object.keys(removed), ['b']);
    assert.equal(replaced.a.status, 'postponed');
    assert.deepEqual(withRecord(undefined, 'x', undefined), {});
  });
});

describe('addDaysIso', () => {
  it('somma i giorni anche a cavallo del mese', () => {
    assert.equal(addDaysIso(7, new Date(2027, 0, 28)), '2027-02-04');
    assert.equal(addDaysIso(0, new Date(2027, 11, 31)), '2027-12-31');
  });
});
