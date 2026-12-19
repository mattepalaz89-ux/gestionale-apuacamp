import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { AppState, GiftVoucher, Member } from '../types';
import {
  addLegacyCredit,
  allocateVoucherUses,
  canRecordVoucherUse,
  filterVouchers,
  memberVoucherCredit,
  migrateLegacyVoucherCredits,
  nextVoucherProgressive,
  releaseVoucherUses,
  restoreVoucherUses,
  voucherCode,
  voucherCreditsByMember,
  voucherRemaining,
  voucherStatus,
  voucherTotals,
} from './giftVouchers';

const TODAY = '2027-05-15';

const voucher = (id: string, over: Partial<GiftVoucher> = {}): GiftVoucher => ({
  id,
  code: `BR-2027-${id}`,
  year: 2027,
  progressive: 1,
  issueDate: '2027-01-10',
  amount: 50,
  buyerName: 'Nonna Pina',
  beneficiaryMemberId: 'm1',
  beneficiaryName: 'Luca Rossi',
  paymentMethod: 'Contanti',
  status: 'attivo',
  uses: [],
  ...over,
});

let seq = 0;
const makeId = () => `u${++seq}`;

describe('codice e progressivo', () => {
  it('scrive BR-anno-numero a tre cifre', () => {
    assert.equal(voucherCode(7, 2027), 'BR-2027-007');
    assert.equal(voucherCode(1234, 2027), 'BR-2027-1234');
  });
  it('prende il più alto dell’anno più uno, annullati compresi', () => {
    const list = [
      voucher('a', { progressive: 3 }),
      voucher('b', { progressive: 5, status: 'annullato' }),
      voucher('c', { progressive: 9, year: 2026 }),
    ];
    assert.equal(nextVoucherProgressive(list, 2027), 6);
    assert.equal(nextVoucherProgressive(list, 2028), 1);
  });
});

describe('stato e residuo', () => {
  it('toglie gli usi dal valore', () => {
    const v = voucher('a', { uses: [{ id: 'x', date: TODAY, amount: 20.1, description: 'Gita' }] });
    assert.equal(voucherRemaining(v), 29.9);
  });
  it('segue l’ordine annullato › usato › scaduto › in sospeso › attivo', () => {
    const used = [{ id: 'x', date: TODAY, amount: 50, description: 'Gita' }];
    assert.equal(voucherStatus(voucher('a', { status: 'annullato', uses: used }), TODAY), 'annullato');
    assert.equal(voucherStatus(voucher('a', { uses: used, expiryDate: '2027-01-01' }), TODAY), 'usato');
    assert.equal(
      voucherStatus(voucher('a', { expiryDate: '2027-05-14', beneficiaryMemberId: undefined }), TODAY),
      'scaduto',
    );
    assert.equal(voucherStatus(voucher('a', { beneficiaryMemberId: undefined }), TODAY), 'in_sospeso');
    assert.equal(voucherStatus(voucher('a', { expiryDate: TODAY }), TODAY), 'attivo');
  });
  it('si può usare solo se attivo o in sospeso', () => {
    assert.equal(canRecordVoucherUse(voucher('a', { beneficiaryMemberId: undefined }), TODAY), true);
    assert.equal(canRecordVoucherUse(voucher('a', { expiryDate: '2027-05-01' }), TODAY), false);
    assert.equal(canRecordVoucherUse(voucher('a', { status: 'annullato' }), TODAY), false);
  });
});

describe('credito del socio', () => {
  const list = [
    voucher('a', { amount: 30 }),
    voucher('b', { amount: 20, uses: [{ id: 'x', date: TODAY, amount: 5, description: 'Gita' }] }),
    voucher('c', { amount: 100, expiryDate: '2027-01-01' }),
    voucher('d', { amount: 100, status: 'annullato' }),
    voucher('e', { amount: 40, beneficiaryMemberId: 'm2' }),
    voucher('f', { amount: 10, beneficiaryMemberId: undefined }),
  ];
  it('somma solo i buoni utilizzabili intestati al socio', () => {
    assert.equal(memberVoucherCredit(list, 'm1', TODAY), 45);
    assert.equal(memberVoucherCredit(list, 'm3', TODAY), 0);
  });
  it('dà il credito di tutti i soci che ne hanno', () => {
    assert.deepEqual(voucherCreditsByMember(list, TODAY), { m1: 45, m2: 40 });
  });
});

describe('uso del credito', () => {
  const list = [
    voucher('old', { issueDate: '2026-12-01', amount: 30 }),
    voucher('soon', { issueDate: '2027-03-01', amount: 20, expiryDate: '2027-06-01' }),
    voucher('other', { amount: 100, beneficiaryMemberId: 'm2' }),
  ];
  const ref = { date: TODAY, description: 'Rifugio', bookingId: 'bk1' };

  it('prende prima il buono che scade prima, poi i più vecchi', () => {
    const out = allocateVoucherUses(list, 'm1', 35, ref, TODAY, makeId);
    assert.ok(out);
    const soon = out.find((v) => v.id === 'soon')!;
    const old = out.find((v) => v.id === 'old')!;
    assert.equal(soon.uses[0].amount, 20);
    assert.equal(soon.uses[0].bookingId, 'bk1');
    assert.equal(old.uses[0].amount, 15);
    assert.equal(out.find((v) => v.id === 'other')!.uses.length, 0);
    assert.equal(list[0].uses.length, 0, 'non modifica l’elenco di partenza');
  });
  it('rifiuta un uso più grande del credito', () => {
    assert.equal(allocateVoucherUses(list, 'm1', 50.01, ref, TODAY, makeId), null);
  });
  it('rifiuta importi nulli o negativi', () => {
    assert.equal(allocateVoucherUses(list, 'm1', 0, ref, TODAY, makeId), null);
    assert.equal(allocateVoucherUses(list, 'm1', -5, ref, TODAY, makeId), null);
  });
  it('non usa buoni scaduti o annullati', () => {
    const blocked = [voucher('x', { expiryDate: '2027-01-01' }), voucher('y', { status: 'annullato' })];
    assert.equal(allocateVoucherUses(blocked, 'm1', 1, ref, TODAY, makeId), null);
  });
});

describe('restituzione del credito', () => {
  const withUses = () =>
    allocateVoucherUses(
      [
        voucher('old', { issueDate: '2026-12-01', amount: 30 }),
        voucher('soon', { amount: 20, expiryDate: '2027-06-01' }),
      ],
      'm1',
      35,
      { date: TODAY, description: 'Rifugio', bookingId: 'bk1' },
      TODAY,
      makeId,
    )!;

  it('toglie tutti gli usi dell’iscrizione', () => {
    const { vouchers, removed } = releaseVoucherUses(withUses(), { bookingId: 'bk1' });
    assert.equal(memberVoucherCredit(vouchers, 'm1', TODAY), 50);
    assert.equal(removed.length, 2);
  });
  it('con un importo toglie prima l’ultimo uso registrato', () => {
    const { vouchers } = releaseVoucherUses(withUses(), { bookingId: 'bk1' }, 10);
    assert.equal(vouchers.find((v) => v.id === 'old')!.uses[0].amount, 5);
    assert.equal(vouchers.find((v) => v.id === 'soon')!.uses[0].amount, 20);
    const { vouchers: v2 } = releaseVoucherUses(withUses(), { bookingId: 'bk1' }, 25);
    assert.equal(v2.find((v) => v.id === 'old')!.uses.length, 0);
    assert.equal(v2.find((v) => v.id === 'soon')!.uses[0].amount, 10);
  });
  it('«Annulla» rimette gli usi com’erano', () => {
    const before = withUses();
    const { vouchers, removed } = releaseVoucherUses(before, { bookingId: 'bk1' }, 25);
    assert.deepEqual(restoreVoucherUses(vouchers, removed), before);
  });
  it('non tocca gli usi di altre iscrizioni o ricevute', () => {
    const list = [
      voucher('a', {
        uses: [
          { id: 'x', date: TODAY, amount: 5, description: 'A', bookingId: 'bk2' },
          { id: 'y', date: TODAY, amount: 5, description: 'B', receiptId: 'r1' },
        ],
      }),
    ];
    const { vouchers } = releaseVoucherUses(list, { receiptId: 'r1' });
    assert.deepEqual(
      vouchers[0].uses.map((u) => u.id),
      ['x'],
    );
    assert.equal(releaseVoucherUses(list, {}).removed.length, 0, 'senza riferimento non toglie niente');
  });
});

describe('passaggio dei vecchi crediti', () => {
  const member = (id: string, over: Partial<Member> = {}) => ({ id, childName: `Socio ${id}`, ...over }) as Member;
  const state = (members: Member[], giftVouchers?: GiftVoucher[]) =>
    ({ profile: { activeYear: 2027 }, members, giftVouchers }) as unknown as AppState;

  it('crea un buono «Credito precedente» e toglie il vecchio campo', () => {
    const out = migrateLegacyVoucherCredits(
      state([
        member('m1', { voucherBalance: 25, voucherNotes: 'Pioggia' }),
        member('m2', { voucherBalance: 0 }),
        member('m3'),
      ]),
      TODAY,
    );
    assert.equal(out.giftVouchers!.length, 1);
    const v = out.giftVouchers![0];
    assert.equal(v.id, 'gv-legacy-m1');
    assert.equal(v.code, 'BR-2027-001');
    assert.equal(v.amount, 25);
    assert.equal(v.notes, 'Pioggia');
    assert.equal(v.beneficiaryMemberId, 'm1');
    assert.equal(v.legacy, true);
    assert.equal(v.transactionId, undefined);
    assert.ok(out.members.every((m) => !('voucherBalance' in m) && !('voucherNotes' in m)));
  });
  it('due volte di fila danno un solo buono', () => {
    const first = migrateLegacyVoucherCredits(state([member('m1', { voucherBalance: 25 })]), TODAY);
    const again = migrateLegacyVoucherCredits({ ...first, members: [member('m1', { voucherBalance: 25 })] }, TODAY);
    assert.equal(again.giftVouchers!.length, 1);
  });
  it('lascia lo stato com’è se non c’è niente da passare', () => {
    const s = state([member('m1')], []);
    assert.equal(migrateLegacyVoucherCredits(s, TODAY), s);
  });
});

describe('riepilogo e filtri', () => {
  const list = [
    voucher('a', { amount: 30, code: 'BR-2027-001' }),
    voucher('b', { amount: 20, beneficiaryMemberId: undefined, beneficiaryName: 'Marta Neri', code: 'BR-2027-002' }),
    voucher('c', { amount: 70, status: 'annullato', code: 'BR-2027-003' }),
  ];
  it('conta i buoni ancora da usare e il loro valore', () => {
    assert.deepEqual(voucherTotals(list, TODAY), { open: 2, openAmount: 50, pending: 1 });
  });
  it('filtra per stato e per testo', () => {
    assert.deepEqual(
      filterVouchers(list, { status: 'in_sospeso', query: '' }, TODAY).map((v) => v.id),
      ['b'],
    );
    assert.deepEqual(
      filterVouchers(list, { status: 'all', query: 'marta' }, TODAY).map((v) => v.id),
      ['b'],
    );
    assert.deepEqual(
      filterVouchers(list, { status: 'all', query: '003' }, TODAY).map((v) => v.id),
      ['c'],
    );
  });
});

describe('credito restituito senza usi registrati (iscrizioni di prima)', () => {
  it('aumenta il buono «Credito precedente» del socio, o lo crea', () => {
    const created = addLegacyCredit([], { id: 'm1', childName: 'Luca' } as Member, 12, 2027, TODAY);
    assert.equal(created.length, 1);
    assert.equal(created[0].id, 'gv-legacy-m1');
    assert.equal(created[0].amount, 12);
    const grown = addLegacyCredit(created, { id: 'm1', childName: 'Luca' } as Member, 3, 2027, TODAY);
    assert.equal(grown.length, 1);
    assert.equal(grown[0].amount, 15);
  });
  it('si possono togliere usi indicati per id', () => {
    const list = [voucher('a', { uses: [{ id: 'x', date: TODAY, amount: 5, description: 'A' }] })];
    assert.equal(releaseVoucherUses(list, { useIds: ['x'] }).vouchers[0].uses.length, 0);
  });
});
