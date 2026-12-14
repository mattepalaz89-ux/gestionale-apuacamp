import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { INITIAL_ASSOCIATION_PROFILE } from '../data/initialData';
import type { CashTransaction, EventBooking, IssuedReceipt, Member, StaffMember } from '../types';
import {
  cardsOverview,
  focusMonth,
  latestTransactions,
  monthlySeries,
  pendingCollections,
  receiptsOverview,
  staffOverview,
  topCategories,
} from './overview';

// Redesign tappa 2b-3 — calcoli della pagina Andamento (CRU-01…07, TES-02, soglie staff, ricevute).

const tx = (over: Partial<CashTransaction>): CashTransaction =>
  ({
    id: Math.random().toString(36).slice(2),
    date: '2027-01-10',
    description: 'x',
    category: 'Evento',
    method: 'Bonifico',
    income: 0,
    expense: 0,
    ...over,
  }) as CashTransaction;
const member = (over: Partial<Member>): Member =>
  ({ id: Math.random().toString(36).slice(2), isPaid: true, expiryDate: '', insuranceType: 'Base', ...over }) as Member;
const booking = (over: Partial<EventBooking>): EventBooking =>
  ({
    id: Math.random().toString(36).slice(2),
    confirmed: true,
    isBalancePaid: false,
    balanceAmount: 50,
    ...over,
  }) as EventBooking;
const today = new Date(2027, 4, 10); // 10 maggio 2027
const inDays = (n: number) => {
  const d = new Date(2027, 4, 10 + n);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

describe('monthlySeries', () => {
  it("date ISO e all'italiana nello stesso mese; altri anni e date illeggibili fuori", () => {
    const { months, undated } = monthlySeries(
      [
        tx({ date: '2027-03-05', income: 100 }),
        tx({ date: '05/03/2027', expense: 40 }),
        tx({ date: '2026-03-05', income: 999 }),
        tx({ date: 'abc', income: 7 }),
        tx({ date: '', expense: 3 }),
      ],
      2027,
    );
    assert.equal(months.length, 12);
    assert.deepEqual(months[2], { month: 3, income: 100, expense: 40 });
    assert.equal(
      months.reduce((s, m) => s + m.income + m.expense, 0),
      140,
    );
    assert.equal(undated, 2);
  });

  it('anno vuoto: dodici mesi a zero', () => {
    const { months, undated } = monthlySeries([], 2027);
    assert.deepEqual(
      months.map((m) => [m.month, m.income, m.expense]),
      Array.from({ length: 12 }, (_, i) => [i + 1, 0, 0]),
    );
    assert.equal(undated, 0);
  });
});

describe('focusMonth', () => {
  it("mese di oggi solo se l'anno coincide", () => {
    assert.equal(focusMonth(2027, today), 5);
    assert.equal(focusMonth(2026, today), 12);
    assert.equal(focusMonth(2028, today), 1);
  });
});

describe('pendingCollections', () => {
  it('saldi aperti delle iscrizioni confermate; tessere da saldare = il numero calcolato con la regola C-1', () => {
    const r = pendingCollections(
      [
        booking({ balanceAmount: 50 }),
        booking({ balanceAmount: 30 }),
        booking({ confirmed: false, balanceAmount: 100 }),
        booking({ isBalancePaid: true, balanceAmount: 100 }),
        booking({ balanceAmount: 0 }),
      ],
      3,
    );
    assert.deepEqual(r, { amount: 80, bookings: 2, unpaidCards: 3 });
  });
});

describe('cardsOverview', () => {
  const profile = {
    ...INITIAL_ASSOCIATION_PROFILE,
    insuranceTypeLabels: { ...(INITIAL_ASSOCIATION_PROFILE.insuranceTypeLabels || {}), Gold: 'Oro' },
  };

  it('in scadenza entro 30 giorni e scadute, solo tessere pagate con una data leggibile', () => {
    const r = cardsOverview(
      [
        member({ expiryDate: inDays(10) }),
        member({ expiryDate: inDays(0) }),
        member({ expiryDate: inDays(-1) }),
        member({ expiryDate: inDays(40) }),
        member({ expiryDate: '' }),
        member({ expiryDate: 'boh' }),
        member({ expiryDate: inDays(5), isPaid: false }),
        member({ expiryDate: '31/12/2026' }),
      ],
      profile,
      today,
    );
    assert.equal(r.total, 8);
    assert.equal(r.expiring, 2);
    assert.equal(r.expired, 2);
  });

  it('conteggio per tipo con i nomi del profilo', () => {
    const r = cardsOverview(
      [member({ insuranceType: 'Gold' }), member({ insuranceType: 'Gold' }), member({ insuranceType: 'Base' })],
      profile,
      today,
    );
    assert.deepEqual(
      r.byType.map((b) => [b.type, b.count]),
      [
        ['Base', 1],
        ['Summer', 0],
        ['Gold', 2],
        ['Platinum', 0],
      ],
    );
    assert.equal(r.byType[2].label, 'Oro');
  });
});

describe('staffOverview', () => {
  const staff = (id: string, over: Partial<StaffMember> = {}) =>
    ({ id, name: id, role: 'Istruttore', ...over }) as StaffMember;
  const pay = (staffId: string, expense: number) => tx({ category: 'Staff', staffId, expense, date: '2027-02-01' });

  it('solo chi va controllato, dal totale più alto; conta i compensi di altre associazioni', () => {
    const r = staffOverview(
      [staff('Anna'), staff('Bruno', { otherAssociationsCompensation: 5000 }), staff('Carla')],
      [pay('Anna', 4100), pay('Bruno', 100), pay('Carla', 200)],
      2027,
    );
    assert.equal(r.count, 3);
    assert.deepEqual(
      r.attention.map((s) => [s.member.name, s.thresholdStatus]),
      [
        ['Bruno', 'exceeded_inps'],
        ['Anna', 'warning_inps'],
      ],
    );
  });

  it('tutti sotto le soglie: nessuno da controllare', () => {
    const r = staffOverview([staff('Anna')], [pay('Anna', 100)], 2027);
    assert.deepEqual(r.attention, []);
  });

  it('usa le soglie personalizzate del profilo', () => {
    const r = staffOverview([staff('Anna')], [pay('Anna', 900)], 2027, { inpsExemption: 1000 });
    assert.equal(r.attention[0]?.thresholdStatus, 'warning_inps');
  });
});

describe('receiptsOverview', () => {
  const receipt = (over: Partial<IssuedReceipt>) =>
    ({ id: 'r', year: 2027, status: 'emessa', amount: 10, ...over }) as IssuedReceipt;
  it("solo l'anno richiesto; le annullate non contano nel totale", () => {
    assert.deepEqual(
      receiptsOverview(
        [
          receipt({ amount: 50 }),
          receipt({ amount: 20 }),
          receipt({ amount: 30, status: 'annullata' }),
          receipt({ amount: 99, year: 2026 }),
        ],
        2027,
      ),
      { issued: 2, amount: 70, cancelled: 1 },
    );
  });
});

describe('topCategories', () => {
  const many = [
    tx({ category: 'Evento', expense: 60 }),
    tx({ category: 'Marketing', expense: 10 }),
    tx({ category: 'Tessere', expense: 5 }),
    tx({ category: 'Servizi esterni', expense: 8 }),
    tx({ category: 'Acquisto Strumenti', expense: 12 }),
    tx({ category: 'Tasse e Formalità', expense: 5 }),
    tx({ category: 'Evento', income: 200 }),
  ];

  it('le prime 5 dalla più alta, con la quota sul totale', () => {
    const r = topCategories(many, 'expense');
    assert.deepEqual(
      r.map((c) => [c.category, c.amount]),
      [
        ['Evento', 60],
        ['Acquisto Strumenti', 12],
        ['Marketing', 10],
        ['Servizi esterni', 8],
        ['Tessere', 5],
      ],
    );
    assert.equal(r[0].share, 0.6);
    const all = topCategories(many, 'expense', 10);
    assert.equal(Math.round(all.reduce((s, c) => s + c.share, 0) * 1000) / 1000, 1);
  });

  it('senza uscite: niente', () => {
    assert.deepEqual(topCategories([tx({ income: 5 })], 'expense'), []);
  });
});

describe('latestTransactions', () => {
  it('i più recenti per data, anche con date miste, al massimo 5', () => {
    const r = latestTransactions(
      [
        tx({ id: 'a', date: '2027-01-01' }),
        tx({ id: 'b', date: '15/03/2027' }),
        tx({ id: 'c', date: '2027-02-01' }),
        tx({ id: 'd', date: '2027-05-01' }),
        tx({ id: 'e', date: '01/04/2027' }),
        tx({ id: 'f', date: '2027-05-09' }),
      ],
      2027,
      today,
    );
    assert.deepEqual(
      r.map((t) => t.id),
      ['f', 'd', 'e', 'b', 'c'],
    );
  });
  it("solo l'anno mostrato e niente movimenti con data futura o illeggibile", () => {
    const r = latestTransactions(
      [
        tx({ id: 'ok1', date: '2027-01-05' }),
        tx({ id: 'tomorrow', date: '2027-05-11' }),
        tx({ id: 'nextYear', date: '2028-01-02' }),
        tx({ id: 'lastYear', date: '2026-12-30' }),
        tx({ id: 'bad', date: 'boh' }),
        tx({ id: 'ok2', date: '10/05/2027' }),
      ],
      2027,
      today,
    );
    assert.deepEqual(
      r.map((t) => t.id),
      ['ok2', 'ok1'],
    );
  });
  it('anno già concluso o futuro: i più recenti di quell’anno (il limite di oggi vale solo per l’anno in corso)', () => {
    const list = [tx({ id: 'jan', date: '2028-01-10' }), tx({ id: 'mar', date: '2028-03-01' }), tx({ id: 'old', date: '2026-12-01' })];
    assert.deepEqual(
      latestTransactions(list, 2028, today).map((t) => t.id),
      ['mar', 'jan'],
    );
    assert.deepEqual(
      latestTransactions(list, 2026, today).map((t) => t.id),
      ['old'],
    );
  });
  it('a parità di data resta l’ordine della lista (il più nuovo inserito è in cima)', () => {
    const r = latestTransactions([tx({ id: 'new', date: '2027-05-01' }), tx({ id: 'old', date: '2027-05-01' })], 2027, today);
    assert.deepEqual(
      r.map((t) => t.id),
      ['new', 'old'],
    );
  });
});
