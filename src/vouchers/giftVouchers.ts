import type { AppState, GiftVoucher, GiftVoucherStatus, GiftVoucherUse, Member } from '../types';

/** Pacchetto E-2: logica pura dei buoni regalo (stato, credito del socio, usi, passaggio dei vecchi crediti). */

const cents = (n: number) => Math.round(n * 100) / 100;

export function voucherCode(progressive: number, year: number): string {
  return `BR-${year}-${String(progressive).padStart(3, '0')}`;
}

/** Progressivo del prossimo buono dell'anno: il più alto più uno, annullati compresi. */
export function nextVoucherProgressive(vouchers: GiftVoucher[], year: number): number {
  return vouchers.reduce((max, v) => (v.year === year ? Math.max(max, v.progressive || 0) : max), 0) + 1;
}

export function voucherUsedAmount(v: GiftVoucher): number {
  return cents((v.uses ?? []).reduce((sum, u) => sum + (Number(u.amount) || 0), 0));
}

export function voucherRemaining(v: GiftVoucher): number {
  return Math.max(0, cents((Number(v.amount) || 0) - voucherUsedAmount(v)));
}

/** Stato mostrato: annullato › usato › scaduto › in sospeso › attivo. La scadenza vale fino a quel giorno compreso. */
export function voucherStatus(v: GiftVoucher, todayIso: string): GiftVoucherStatus {
  if (v.status === 'annullato') return 'annullato';
  if (voucherRemaining(v) <= 0) return 'usato';
  if (v.expiryDate && v.expiryDate < todayIso) return 'scaduto';
  if (!v.beneficiaryMemberId) return 'in_sospeso';
  return 'attivo';
}

/** Un uso si può registrare sui buoni attivi o in sospeso (non annullati, non scaduti, con residuo). */
export function canRecordVoucherUse(v: GiftVoucher, todayIso: string): boolean {
  const s = voucherStatus(v, todayIso);
  return s === 'attivo' || s === 'in_sospeso';
}

const usableFor = (v: GiftVoucher, memberId: string, todayIso: string) =>
  v.beneficiaryMemberId === memberId && voucherStatus(v, todayIso) === 'attivo';

export function memberVoucherCredit(vouchers: GiftVoucher[], memberId: string, todayIso: string): number {
  return cents(vouchers.filter((v) => usableFor(v, memberId, todayIso)).reduce((s, v) => s + voucherRemaining(v), 0));
}

export function voucherCreditsByMember(vouchers: GiftVoucher[], todayIso: string): Record<string, number> {
  const out: Record<string, number> = {};
  for (const v of vouchers) {
    if (!v.beneficiaryMemberId || voucherStatus(v, todayIso) !== 'attivo') continue;
    out[v.beneficiaryMemberId] = cents((out[v.beneficiaryMemberId] ?? 0) + voucherRemaining(v));
  }
  return out;
}

/** Ordine in cui si consumano i buoni: prima quelli che scadono prima, poi i più vecchi. */
function allocationOrder(a: GiftVoucher, b: GiftVoucher): number {
  const ea = a.expiryDate || '9999-12-31';
  const eb = b.expiryDate || '9999-12-31';
  if (ea !== eb) return ea < eb ? -1 : 1;
  if (a.issueDate !== b.issueDate) return a.issueDate < b.issueDate ? -1 : 1;
  if (a.year !== b.year) return a.year - b.year;
  return (a.progressive || 0) - (b.progressive || 0);
}

export interface VoucherUseRef {
  date: string;
  description: string;
  bookingId?: string;
  receiptId?: string;
}

/**
 * Registra un uso del credito del socio su uno o più buoni. Restituisce un nuovo elenco,
 * oppure null se l'importo non è valido o il credito non basta (mai residui negativi).
 */
export function allocateVoucherUses(
  vouchers: GiftVoucher[],
  memberId: string,
  amount: number,
  ref: VoucherUseRef,
  todayIso: string,
  makeId: () => string,
): GiftVoucher[] | null {
  let left = cents(Number(amount) || 0);
  if (left <= 0 || left > memberVoucherCredit(vouchers, memberId, todayIso)) return null;
  const order = vouchers.filter((v) => usableFor(v, memberId, todayIso)).sort(allocationOrder);
  const take = new Map<string, number>();
  for (const v of order) {
    if (left <= 0) break;
    const part = Math.min(left, voucherRemaining(v));
    take.set(v.id, part);
    left = cents(left - part);
  }
  return vouchers.map((v) => {
    const part = take.get(v.id);
    if (!part) return v;
    const use: GiftVoucherUse = {
      id: makeId(),
      date: ref.date,
      amount: part,
      description: ref.description,
      ...(ref.bookingId ? { bookingId: ref.bookingId } : {}),
      ...(ref.receiptId ? { receiptId: ref.receiptId } : {}),
    };
    return { ...v, uses: [...(v.uses ?? []), use] };
  });
}

/** Un uso tolto (o ridotto), com'era prima: serve a «Annulla». */
export interface RemovedVoucherUse {
  voucherId: string;
  use: GiftVoucherUse;
  /** Posizione dell'uso nel buono, per rimetterlo allo stesso posto. */
  index: number;
}

export interface VoucherUseMatch {
  bookingId?: string;
  receiptId?: string;
  useIds?: string[];
}

const matches = (u: GiftVoucherUse, m: VoucherUseMatch) =>
  (!!m.bookingId && u.bookingId === m.bookingId) ||
  (!!m.receiptId && u.receiptId === m.receiptId) ||
  (!!m.useIds && m.useIds.includes(u.id));

/**
 * Toglie gli usi collegati (a un'iscrizione, una ricevuta o un singolo uso). Con `amount` restituisce solo
 * quell'importo, partendo dall'ultimo uso registrato (l'eventuale uso a metà si riduce).
 */
export function releaseVoucherUses(
  vouchers: GiftVoucher[],
  match: VoucherUseMatch,
  amount?: number,
): { vouchers: GiftVoucher[]; removed: RemovedVoucherUse[] } {
  const found: { v: GiftVoucher; u: GiftVoucherUse; rank: number; idx: number }[] = [];
  const ranked = [...vouchers].sort(allocationOrder);
  for (const v of vouchers) {
    (v.uses ?? []).forEach((u, idx) => {
      if (matches(u, match)) found.push({ v, u, rank: ranked.indexOf(v), idx });
    });
  }
  // Dal più recente: data più nuova, poi il buono consumato per ultimo, poi l'ultimo uso del buono.
  found.sort((a, b) => (a.u.date !== b.u.date ? (a.u.date < b.u.date ? 1 : -1) : b.rank - a.rank || b.idx - a.idx));

  let left = amount === undefined ? Infinity : cents(Number(amount) || 0);
  const changes = new Map<string, Map<string, number | null>>(); // voucherId → useId → nuovo importo (null = tolto)
  const removed: RemovedVoucherUse[] = [];
  for (const { v, u, idx } of found) {
    if (left <= 0) break;
    const amt = Number(u.amount) || 0;
    const next = amt <= left ? null : cents(amt - left);
    left = next === null ? cents(left - amt) : 0;
    if (!changes.has(v.id)) changes.set(v.id, new Map());
    changes.get(v.id)!.set(u.id, next);
    removed.push({ voucherId: v.id, use: u, index: idx });
  }
  if (removed.length === 0) return { vouchers, removed };
  return {
    vouchers: vouchers.map((v) => {
      const c = changes.get(v.id);
      if (!c) return v;
      const uses = (v.uses ?? []).flatMap((u) => {
        if (!c.has(u.id)) return [u];
        const next = c.get(u.id);
        return next === null || next === undefined ? [] : [{ ...u, amount: next }];
      });
      return { ...v, uses };
    }),
    removed,
  };
}

/** Rimette gli usi tolti com'erano (solo sui buoni che esistono ancora). */
export function restoreVoucherUses(vouchers: GiftVoucher[], removed: RemovedVoucherUse[]): GiftVoucher[] {
  if (removed.length === 0) return vouchers;
  return vouchers.map((v) => {
    const mine = removed.filter((r) => r.voucherId === v.id);
    if (mine.length === 0) return v;
    const uses = [...(v.uses ?? [])];
    for (const { use, index } of [...mine].sort((a, b) => a.index - b.index)) {
      const at = uses.findIndex((u) => u.id === use.id);
      if (at >= 0) uses[at] = use;
      else uses.splice(Math.min(index, uses.length), 0, use);
    }
    return { ...v, uses };
  });
}

export const legacyVoucherId = (memberId: string) => `gv-legacy-${memberId}`;

const memberName = (m: Member) => (m.childName || m.parentName || '').trim();

function legacyVoucher(
  vouchers: GiftVoucher[],
  m: Member,
  amount: number,
  year: number,
  todayIso: string,
): GiftVoucher {
  const progressive = nextVoucherProgressive(vouchers, year);
  return {
    id: legacyVoucherId(m.id),
    code: voucherCode(progressive, year),
    year,
    progressive,
    issueDate: todayIso,
    amount,
    buyerName: '',
    beneficiaryMemberId: m.id,
    beneficiaryName: memberName(m),
    legacy: true,
    status: 'attivo',
    createdAt: todayIso,
    uses: [],
  };
}

/**
 * Credito da rendere al socio per un'iscrizione registrata prima dei buoni regalo (il buono era stato scalato
 * dal vecchio «Buono spesa», senza usi da togliere): va sul suo buono «Credito precedente», creato se manca.
 */
export function addLegacyCredit(
  vouchers: GiftVoucher[],
  member: Member,
  amount: number,
  year: number,
  todayIso: string,
): GiftVoucher[] {
  const add = cents(Number(amount) || 0);
  if (add <= 0) return vouchers;
  const id = legacyVoucherId(member.id);
  const current = vouchers.find((v) => v.id === id);
  if (!current) return [...vouchers, legacyVoucher(vouchers, member, add, year, todayIso)];
  if (current.status === 'annullato') {
    const fresh = legacyVoucher(vouchers, member, add, year, todayIso);
    return [...vouchers, { ...fresh, id: `${id}-${fresh.year}-${fresh.progressive}` }];
  }
  return vouchers.map((v) => (v.id === id ? { ...v, amount: cents(v.amount + add) } : v));
}

/**
 * I «Buono spesa (€)» scritti a mano sulla scheda del socio diventano buoni «Credito precedente»
 * (id fisso per socio: rifatto due volte dà sempre un solo buono). Poi il vecchio campo si toglie.
 */
export function migrateLegacyVoucherCredits(state: AppState, todayIso: string): AppState {
  const members = state.members ?? [];
  const hasOld = members.some((m) => 'voucherBalance' in m || 'voucherNotes' in m);
  if (!hasOld) return state;
  const year = Number(state.profile?.activeYear) || Number(todayIso.slice(0, 4));
  let vouchers = [...(state.giftVouchers ?? [])];
  for (const m of members) {
    const balance = cents(Number(m.voucherBalance) || 0);
    if (balance <= 0 || vouchers.some((v) => v.id === legacyVoucherId(m.id))) continue;
    const created = legacyVoucher(vouchers, m, balance, year, todayIso);
    vouchers = [...vouchers, m.voucherNotes?.trim() ? { ...created, notes: m.voucherNotes.trim() } : created];
  }
  return {
    ...state,
    members: members.map((m) => {
      if (!('voucherBalance' in m) && !('voucherNotes' in m)) return m;
      const { voucherBalance: _b, voucherNotes: _n, ...rest } = m;
      return rest as Member;
    }),
    giftVouchers: vouchers,
  };
}

export function voucherTotals(
  vouchers: GiftVoucher[],
  todayIso: string,
): { open: number; openAmount: number; pending: number } {
  let open = 0;
  let openAmount = 0;
  let pending = 0;
  for (const v of vouchers) {
    if (!canRecordVoucherUse(v, todayIso)) continue;
    open++;
    openAmount += voucherRemaining(v);
    if (voucherStatus(v, todayIso) === 'in_sospeso') pending++;
  }
  return { open, openAmount: cents(openAmount), pending };
}

export type VoucherStatusFilter = 'all' | GiftVoucherStatus;

export interface VoucherFilters {
  status: VoucherStatusFilter;
  query: string;
}

export function filterVouchers(vouchers: GiftVoucher[], filters: VoucherFilters, todayIso: string): GiftVoucher[] {
  const q = filters.query.trim().toLowerCase();
  return vouchers.filter((v) => {
    if (filters.status !== 'all' && voucherStatus(v, todayIso) !== filters.status) return false;
    if (!q) return true;
    return [v.code, v.buyerName, v.beneficiaryName, v.notes ?? ''].join(' ').toLowerCase().includes(q);
  });
}
