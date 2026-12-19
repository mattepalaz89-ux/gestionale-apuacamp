import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { Member } from '../types';
import type { MemberSortField } from '../utils/finance';
import {
  DEFAULT_MEMBER_SORT,
  MEMBER_SORT_OPTIONS,
  NO_MEMBER_FILTERS,
  STATUS_FILTERS,
  activeMemberFilterCount,
  cardTypeCounts,
  filterMembers,
  isMemberFiltered,
  membersNeedingRenewal,
  nextMemberSort,
  tessera365Count,
  visibleSlice,
} from './registry';

// Redesign tappa 2b-5a — regole dell'elenco soci (SOC-10, SOC-12): le stesse di MembersView prima della tappa.

const member = (id: string, childName: string, extra: Partial<Member> = {}): Member => ({
  id,
  childName,
  birthDate: '',
  birthPlace: '',
  group: '6-11',
  childFiscalCode: '',
  childAddress: '',
  parentName: '',
  parentFiscalCode: '',
  parentPhone: '',
  parentEmail: '',
  membershipCardNumber: 'T-' + id,
  isPaid: true,
  expiryDate: '31/12/2027',
  insuranceType: 'Gold',
  photoConsent: true,
  allergies: '',
  notesConditions: '',
  formSignedAndArchived: false,
  ...extra,
});

const anna = member('a', 'Anna Rossi', {
  childFiscalCode: 'RSSNNA16A41F023X',
  parentPhone: '333 1234567',
  isPaid: false,
  allergies: 'Arachidi',
  group: '3-6',
});
const zeno = member('z', 'Zeno Bianchi', { photoConsent: false, confirmationEmailSent: false });
const carlo = member('c', 'Carlo Verdi', {
  notesConditions: 'Asma',
  insuranceType: 'Platinum',
  signedFormEmailSent: true,
});
const all = [zeno, anna, carlo];
const names = (list: Member[]) => list.map((m) => m.childName);
const search = (q: string) => filterMembers(all, { ...NO_MEMBER_FILTERS, search: q }, DEFAULT_MEMBER_SORT);
const status = (s: (typeof STATUS_FILTERS)[number]) =>
  names(filterMembers(all, { ...NO_MEMBER_FILTERS, status: s }, DEFAULT_MEMBER_SORT));

describe('filterMembers', () => {
  it('cerca ignorando le maiuscole, anche nel telefono e nel codice fiscale', () => {
    assert.deepEqual(names(search('ROSSI')), ['Anna Rossi']);
    assert.deepEqual(names(search('333')), ['Anna Rossi']);
    assert.deepEqual(names(search('rssnna')), ['Anna Rossi']);
    assert.deepEqual(search('Nessuno'), []);
  });

  it('filtra per stato con le regole di oggi', () => {
    assert.deepEqual(status('UNPAID'), ['Anna Rossi']);
    assert.deepEqual(status('PAID'), ['Carlo Verdi', 'Zeno Bianchi']);
    assert.deepEqual(status('MEDICAL'), ['Anna Rossi', 'Carlo Verdi']);
    assert.deepEqual(status('NO_PHOTO'), ['Zeno Bianchi']);
    assert.deepEqual(status('EMAIL_PENDING'), ['Zeno Bianchi']);
    assert.deepEqual(status('FORM_EMAIL_SENT'), ['Carlo Verdi']);
    assert.deepEqual(status('FORM_EMAIL_PENDING'), ['Anna Rossi', 'Zeno Bianchi']);
    assert.deepEqual(status('ALL'), ['Anna Rossi', 'Carlo Verdi', 'Zeno Bianchi']);
  });

  it('filtra per tipo di tessera e per gruppo', () => {
    const f = (over: Partial<typeof NO_MEMBER_FILTERS>) =>
      names(filterMembers(all, { ...NO_MEMBER_FILTERS, ...over }, DEFAULT_MEMBER_SORT));
    assert.deepEqual(f({ cardType: 'Platinum' }), ['Carlo Verdi']);
    assert.deepEqual(f({ group: '3-6' }), ['Anna Rossi']);
  });

  it('pacchetto E-2: «Con buono» e l’ordine per buono usano il credito dei buoni regalo', () => {
    const credits = { c: 5, z: 40 };
    assert.deepEqual(
      names(filterMembers(all, { ...NO_MEMBER_FILTERS, status: 'WITH_VOUCHER' }, DEFAULT_MEMBER_SORT, credits)),
      ['Carlo Verdi', 'Zeno Bianchi'],
    );
    assert.deepEqual(
      names(filterMembers(all, NO_MEMBER_FILTERS, { field: 'voucherBalance', dir: 'desc' }, credits)),
      ['Zeno Bianchi', 'Carlo Verdi', 'Anna Rossi'],
    );
    assert.deepEqual(status('WITH_VOUCHER'), []);
  });

  it('ordina nel verso chiesto', () => {
    assert.deepEqual(names(filterMembers(all, NO_MEMBER_FILTERS, { field: 'childName', dir: 'desc' })), [
      'Zeno Bianchi',
      'Carlo Verdi',
      'Anna Rossi',
    ]);
  });
});

describe('ordinamento', () => {
  it('la stessa colonna inverte il verso, una nuova parte dalla A', () => {
    assert.deepEqual(nextMemberSort('childName', DEFAULT_MEMBER_SORT), { field: 'childName', dir: 'desc' });
    assert.deepEqual(nextMemberSort('group', DEFAULT_MEMBER_SORT), { field: 'group', dir: 'asc' });
  });

  it('"Ordina per" copre tutti i campi', () => {
    const fields: MemberSortField[] = [
      'childName',
      'childFiscalCode',
      'parentName',
      'parentEmail',
      'group',
      'membershipCardNumber',
      'insuranceType',
      'cardValidityType',
      'expiryDate',
      'voucherBalance',
      'isPaid',
    ];
    const covered = new Set(MEMBER_SORT_OPTIONS.map((o) => o.field));
    assert.deepEqual(
      fields.filter((f) => !covered.has(f)),
      [],
    );
    assert.equal(new Set(MEMBER_SORT_OPTIONS.map((o) => o.value)).size, MEMBER_SORT_OPTIONS.length);
    assert.ok(MEMBER_SORT_OPTIONS.some((o) => o.field === 'childName' && o.dir === 'desc'));
  });
});

describe('filtri attivi', () => {
  it('conta tipo, gruppo e stato, non la ricerca', () => {
    assert.equal(activeMemberFilterCount({ ...NO_MEMBER_FILTERS, search: 'x', status: 'PAID' }), 1);
    assert.equal(isMemberFiltered({ ...NO_MEMBER_FILTERS, search: 'x' }), true);
    assert.equal(isMemberFiltered({ ...NO_MEMBER_FILTERS, search: '   ' }), false);
    assert.equal(isMemberFiltered(NO_MEMBER_FILTERS), false);
  });
});

describe('membersNeedingRenewal', () => {
  it('tiene chi non ha numero, non ha pagato o scade entro 60 giorni', () => {
    const ref = new Date(2027, 0, 10);
    const list = [
      member('n', 'Senza numero', { membershipCardNumber: '' }),
      member('w', 'In attesa', { membershipCardNumber: 'In attesa di numero' }),
      member('u', 'Non pagato', { isPaid: false, expiryDate: '31/12/2027' }),
      member('d', 'Senza scadenza', { expiryDate: '' }),
      member('s', 'Scade presto', { expiryDate: '2027-02-20' }),
      member('o', 'In regola', { expiryDate: '2027-07-29' }),
    ];
    assert.deepEqual(names(membersNeedingRenewal(list, ref)), [
      'Senza numero',
      'In attesa',
      'Non pagato',
      'Senza scadenza',
      'Scade presto',
    ]);
  });
});

describe('conteggi', () => {
  it("usa i tipi di tessera dell'associazione", () => {
    const list = [
      member('1', 'A', { insuranceType: 'ORD' }),
      member('2', 'B', { insuranceType: 'ORD', cardValidityType: 'tessera_365' }),
      member('3', 'C', { insuranceType: 'SOST' }),
    ];
    assert.deepEqual(
      cardTypeCounts(list, [
        { id: 'ORD', label: 'Socio ordinario' },
        { id: 'SOST', label: 'Socio sostenitore' },
      ]),
      [
        { id: 'ORD', label: 'Socio ordinario', count: 2 },
        { id: 'SOST', label: 'Socio sostenitore', count: 1 },
      ],
    );
    assert.equal(tessera365Count(list), 1);
  });
});

describe('visibleSlice', () => {
  it('mostra i primi e conta quelli che restano', () => {
    const rows = Array.from({ length: 120 }, (_, i) => i);
    assert.deepEqual(visibleSlice(rows, 50).shown.length, 50);
    assert.equal(visibleSlice(rows, 50).remaining, 70);
    assert.deepEqual(visibleSlice([1, 2, 3], 100), { shown: [1, 2, 3], remaining: 0 });
  });
});
