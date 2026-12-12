import type { Member } from '../types';
import type { MessageKey } from '../i18n';
import { isMemberFormEmailSent, sortMembersList, type MemberSortField, type SortDirection } from '../utils/finance';
import { diffDays, parseAnyDate } from '../utils/notifications';

// Redesign tappa 2b-5a — regole dell'elenco soci (SOC-10, SOC-12, SOC-26): le stesse di MembersView prima della tappa.

export type MemberStatusFilter =
  | 'ALL'
  | 'PAID'
  | 'UNPAID'
  | 'TESSERA_365'
  | 'WITH_VOUCHER'
  | 'FORM_EMAIL_SENT'
  | 'FORM_EMAIL_PENDING'
  | 'SIGNED_FORM'
  | 'UNSIGNED_FORM'
  | 'EMAIL_PENDING'
  | 'MEDICAL'
  | 'NO_PHOTO';

export const STATUS_FILTERS: readonly MemberStatusFilter[] = [
  'ALL',
  'PAID',
  'UNPAID',
  'TESSERA_365',
  'WITH_VOUCHER',
  'FORM_EMAIL_SENT',
  'FORM_EMAIL_PENDING',
  'SIGNED_FORM',
  'UNSIGNED_FORM',
  'EMAIL_PENDING',
  'MEDICAL',
  'NO_PHOTO',
];

export interface MemberFilters {
  search: string;
  /** Id del tipo di tessera, o 'ALL'. */
  cardType: string;
  /** Id del gruppo d'età, o 'ALL'. */
  group: string;
  status: MemberStatusFilter;
}

export const NO_MEMBER_FILTERS: MemberFilters = { search: '', cardType: 'ALL', group: 'ALL', status: 'ALL' };

/** I filtri che sul telefono stanno dietro "Filtri" (la ricerca è sempre visibile). */
export function activeMemberFilterCount(f: MemberFilters): number {
  return (f.cardType !== 'ALL' ? 1 : 0) + (f.group !== 'ALL' ? 1 : 0) + (f.status !== 'ALL' ? 1 : 0);
}

/** Qualcosa nasconde dei soci: serve "Togli i filtri". */
export function isMemberFiltered(f: MemberFilters): boolean {
  return activeMemberFilterCount(f) > 0 || f.search.trim() !== '';
}

function matchesStatus(m: Member, status: MemberStatusFilter): boolean {
  switch (status) {
    case 'PAID':
      return m.isPaid;
    case 'UNPAID':
      return !m.isPaid;
    case 'TESSERA_365':
      return m.cardValidityType === 'tessera_365';
    case 'WITH_VOUCHER':
      return (m.voucherBalance || 0) > 0;
    case 'FORM_EMAIL_SENT':
      return isMemberFormEmailSent(m);
    case 'FORM_EMAIL_PENDING':
      return !isMemberFormEmailSent(m);
    case 'SIGNED_FORM':
      return m.formSignedAndArchived;
    case 'UNSIGNED_FORM':
      return !m.formSignedAndArchived;
    case 'EMAIL_PENDING':
      return m.confirmationEmailSent === false;
    case 'MEDICAL':
      return !!m.allergies || !!m.notesConditions;
    case 'NO_PHOTO':
      return !m.photoConsent;
    default:
      return true;
  }
}

function matchesSearch(m: Member, q: string): boolean {
  const lower = q.toLowerCase();
  return (
    [m.childName, m.parentName, m.childFiscalCode, m.parentFiscalCode, m.parentEmail, m.membershipCardNumber].some(
      (field) => (field || '').toLowerCase().includes(lower),
    ) || (m.parentPhone || '').includes(q)
  );
}

export interface MemberSort {
  field: MemberSortField;
  dir: SortDirection;
}

export const DEFAULT_MEMBER_SORT: MemberSort = { field: 'childName', dir: 'asc' };

export function filterMembers(members: Member[], f: MemberFilters, sort: MemberSort): Member[] {
  const q = f.search.trim();
  const shown = members.filter((m) => {
    if (f.cardType !== 'ALL' && m.insuranceType !== f.cardType) return false;
    if (f.group !== 'ALL' && m.group !== f.group) return false;
    if (!matchesStatus(m, f.status)) return false;
    return q ? matchesSearch(m, q) : true;
  });
  return sortMembersList(shown, sort.field, sort.dir);
}

/** Clic su un'intestazione: la stessa colonna inverte il verso; una nuova parte dalla A (come prima). */
export function nextMemberSort(field: MemberSortField, current: MemberSort): MemberSort {
  if (current.field === field) return { field, dir: current.dir === 'asc' ? 'desc' : 'asc' };
  return { field, dir: 'asc' };
}

export const MEMBER_SORT_OPTIONS: readonly {
  value: string;
  field: MemberSortField;
  dir: SortDirection;
  label: MessageKey;
}[] = [
  { value: 'childName-asc', field: 'childName', dir: 'asc', label: 'members.sort.nameAsc' },
  { value: 'childName-desc', field: 'childName', dir: 'desc', label: 'members.sort.nameDesc' },
  { value: 'childFiscalCode-asc', field: 'childFiscalCode', dir: 'asc', label: 'members.sort.fiscalCode' },
  { value: 'parentName-asc', field: 'parentName', dir: 'asc', label: 'members.sort.parent' },
  { value: 'parentEmail-asc', field: 'parentEmail', dir: 'asc', label: 'members.sort.email' },
  { value: 'group-asc', field: 'group', dir: 'asc', label: 'members.sort.group' },
  { value: 'membershipCardNumber-asc', field: 'membershipCardNumber', dir: 'asc', label: 'members.sort.cardNumber' },
  { value: 'insuranceType-asc', field: 'insuranceType', dir: 'asc', label: 'members.sort.cardType' },
  { value: 'cardValidityType-asc', field: 'cardValidityType', dir: 'asc', label: 'members.sort.validity' },
  { value: 'expiryDate-asc', field: 'expiryDate', dir: 'asc', label: 'members.sort.expiryAsc' },
  { value: 'expiryDate-desc', field: 'expiryDate', dir: 'desc', label: 'members.sort.expiryDesc' },
  { value: 'voucherBalance-desc', field: 'voucherBalance', dir: 'desc', label: 'members.sort.voucher' },
  { value: 'isPaid-asc', field: 'isPaid', dir: 'asc', label: 'members.sort.unpaidFirst' },
];

/** La voce di "Ordina per" che corrisponde all'ordinamento; se non c'è, la prima. */
export function sortOptionValue(sort: MemberSort): string {
  const value = `${sort.field}-${sort.dir}`;
  return MEMBER_SORT_OPTIONS.some((o) => o.value === value) ? value : '';
}

/** Soci da rinnovare: senza numero (o "in attesa"/"da assegnare"), non pagati, senza scadenza o entro 60 giorni. */
export function membersNeedingRenewal(members: Member[], ref: Date = new Date()): Member[] {
  return members.filter((m) => {
    const cardNum = (m.membershipCardNumber || '').trim().toLowerCase();
    if (!cardNum || cardNum.includes('attesa') || cardNum.includes('assegnare')) return true;
    if (!m.isPaid) return true;
    const exp = parseAnyDate(m.expiryDate);
    if (!exp) return true;
    return diffDays(exp, ref) <= 60;
  });
}

export function cardTypeCounts(
  members: Member[],
  cardTypes: readonly { id: string; label: string }[],
): { id: string; label: string; count: number }[] {
  return cardTypes.map((ct) => ({
    id: ct.id,
    label: ct.label,
    count: members.filter((m) => m.insuranceType === ct.id).length,
  }));
}

export function tessera365Count(members: Member[]): number {
  return members.filter((m) => m.cardValidityType === 'tessera_365').length;
}

/** Soci mostrati alla volta (scelta 10). */
export const MEMBERS_PAGE_SIZE = 50;

export function visibleSlice<T>(rows: T[], limit: number): { shown: T[]; remaining: number } {
  return { shown: rows.slice(0, limit), remaining: Math.max(0, rows.length - limit) };
}
