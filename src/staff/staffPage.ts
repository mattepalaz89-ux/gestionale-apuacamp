// Pagina Persone › Staff e compensi (redesign 2b-9): regole pure dei pannelli.
// Le regole di prima (StaffView) restano uguali: stesse causali, stessi limiti delle soglie,
// stesso movimento in cassa. In più l'«Annulla» dopo l'eliminazione di un collaboratore.
import type {
  AppState,
  AssociationProfile,
  CashTransaction,
  Member,
  PaymentAccountId,
  PaymentMethod,
  StaffMember,
  StaffPaymentKind,
  StaffThresholdsConfig,
} from '../types';
import { t, type MessageKey } from '../i18n';
import { formatIsoToDisplay, parseToIsoDate } from '../utils/dates';
import { cardStatus } from '../members/renewal';
import {
  getStaffExternalCompensationForYear,
  LEGACY_STAFF_PAYMENT_LABELS,
  STAFF_PAYMENT_KIND_LABELS,
  staffDefaultKind,
  staffPaymentKindOf,
  type LegacyStaffPaymentMatch,
  type StaffAnnualSummary,
} from '../utils/staff';

/** Pacchetto E-3: tre tipi; solo il lavoro sportivo conta nella soglia. */
export const STAFF_PAYMENT_KINDS: readonly StaffPaymentKind[] = ['compenso_sportivo', 'partita_iva', 'rimborso_spese'];
export const STAFF_PAYMENT_METHODS: readonly PaymentMethod[] = ['Bonifico', 'Paypal', 'POS', 'Contanti'];

/** Numero scritto a mano: virgola o punto come decimali; NaN se non è un numero. */
export function parseAmount(s: string): number {
  const clean = s.trim().replace(/\s/g, '').replace(',', '.');
  return clean === '' ? NaN : Number(clean);
}

export interface StaffForm {
  name: string;
  role: string;
  fiscalCode: string;
  phone: string;
  email: string;
  otherComp: string;
  otherNotes: string;
  /** Pacchetto E-3: come lo paghiamo di solito. */
  defaultKind: 'compenso_sportivo' | 'partita_iva';
  /** Pacchetto E-4: socio collegato, '' se nessuno. */
  memberId: string;
}
export type StaffFormErrors = Partial<Record<'name' | 'otherComp', MessageKey>>;

export function emptyStaffForm(): StaffForm {
  return {
    name: '',
    role: 'Istruttore Sportivo / Educatore Outdoor',
    fiscalCode: '',
    phone: '',
    email: '',
    otherComp: '0',
    otherNotes: '',
    defaultKind: 'compenso_sportivo',
    memberId: '',
  };
}

export function staffFormFor(m: StaffMember, year: number): StaffForm {
  return {
    name: m.name,
    role: m.role,
    fiscalCode: m.fiscalCode || '',
    phone: m.phone || '',
    email: m.email || '',
    otherComp: String(getStaffExternalCompensationForYear(m, year)),
    otherNotes: m.otherAssociationsNotes || '',
    defaultKind: m.defaultPaymentKind === 'partita_iva' ? 'partita_iva' : 'compenso_sportivo',
    memberId: m.memberId || '',
  };
}

/** I dati del socio che servono al collaboratore. */
function memberData(m: Member): Pick<StaffForm, 'name' | 'fiscalCode' | 'phone' | 'email'> {
  return {
    name: (m.childName || '').trim(),
    fiscalCode: (m.childFiscalCode || '').trim(),
    phone: (m.parentPhone || '').trim(),
    email: (m.parentEmail || '').trim(),
  };
}

/**
 * Pacchetto E-4: collega (o scollega, con `null`) il socio. I campi vuoti, o ancora uguali a quelli del socio
 * collegato prima, prendono i dati del socio; quelli scritti a mano restano.
 */
export function withLinkedMember(f: StaffForm, member: Member | null, members: Member[]): StaffForm {
  if (!member) return { ...f, memberId: '' };
  const before = members.find((m) => m.id === f.memberId);
  const old = before ? memberData(before) : null;
  const next = memberData(member);
  const out: StaffForm = { ...f, memberId: member.id };
  for (const key of ['name', 'fiscalCode', 'phone', 'email'] as const) {
    const current = f[key].trim();
    if (next[key] && (!current || (old && current === old[key]))) out[key] = next[key];
  }
  return out;
}

export interface MembershipNotice {
  key: MessageKey;
  params?: Record<string, string>;
}

/** Pacchetto E-4: per il lavoro sportivo, una riga se il collaboratore non è socio con la tessera valida alla data. */
export function membershipNotice(staff: StaffMember | undefined, members: Member[], date: string): MembershipNotice | null {
  if (!staff) return null;
  const member = staff.memberId ? members.find((m) => m.id === staff.memberId) : undefined;
  if (!member) return { key: 'staff.pay.membership.notLinked' };
  const issued = parseToIsoDate(member.cardIssueDate || '');
  if (issued && date && issued > date) return { key: 'staff.pay.membership.from', params: { date: formatIsoToDisplay(issued) } };
  const [y, mo, d] = (date || '').split('-').map(Number);
  const ref = y && mo && d ? new Date(y, mo - 1, d) : new Date();
  const status = cardStatus(member, ref);
  if (status.kind === 'missing') return { key: 'staff.pay.membership.missing' };
  if (status.kind === 'expired') {
    const exp = parseToIsoDate(member.expiryDate || '');
    return { key: 'staff.pay.membership.expired', params: { date: exp ? formatIsoToDisplay(exp) : member.expiryDate } };
  }
  if (status.kind === 'unpaid') return { key: 'staff.pay.membership.unpaid' };
  return null;
}

export const membershipNoticeText = (n: MembershipNotice | null): string => (n ? t(n.key, n.params) : '');

export function validateStaffForm(f: StaffForm): StaffFormErrors {
  const errors: StaffFormErrors = {};
  if (!f.name.trim()) errors.name = 'staff.form.nameError';
  if (f.otherComp.trim() !== '') {
    const n = parseAmount(f.otherComp);
    if (!Number.isFinite(n) || n < 0) errors.otherComp = 'staff.form.amountError';
  }
  return errors;
}

export function staffMemberFromForm(
  f: StaffForm,
  existing: StaffMember | null,
  year: number,
  makeId: () => string,
): StaffMember {
  const ext = Math.max(0, parseAmount(f.otherComp) || 0);
  if (!existing) {
    return {
      id: makeId(),
      name: f.name.trim(),
      role: f.role.trim() || 'Collaboratore Sportivo',
      fiscalCode: f.fiscalCode.trim() || undefined,
      phone: f.phone.trim(),
      email: f.email.trim(),
      otherAssociationsCompensation: ext,
      otherAssociationsCompensationByYear: { [year]: ext },
      otherAssociationsNotes: f.otherNotes.trim() || undefined,
      ...(f.defaultKind === 'partita_iva' ? { defaultPaymentKind: 'partita_iva' as const } : {}),
      ...(f.memberId ? { memberId: f.memberId } : {}),
    };
  }
  const { defaultPaymentKind: _old, memberId: _oldMember, ...rest } = existing;
  return {
    ...rest,
    ...(f.defaultKind === 'partita_iva' ? { defaultPaymentKind: 'partita_iva' as const } : {}),
    ...(f.memberId ? { memberId: f.memberId } : {}),
    name: f.name.trim() || existing.name,
    role: f.role.trim() || existing.role,
    fiscalCode: f.fiscalCode.trim() || undefined,
    phone: f.phone.trim() || undefined,
    email: f.email.trim() || undefined,
    otherAssociationsCompensation: ext,
    otherAssociationsCompensationByYear: { ...(existing.otherAssociationsCompensationByYear || {}), [year]: ext },
    otherAssociationsNotes: f.otherNotes.trim() || undefined,
  };
}

/** «Annulla» dopo l'eliminazione: il collaboratore torna al suo posto e i suoi pagamenti tornano collegati. */
export function restoreStaffMember(state: AppState, member: StaffMember, index: number, txIds: string[]): AppState {
  if (state.staff.some((s) => s.id === member.id)) return state;
  const at = Math.max(0, Math.min(index, state.staff.length));
  const ids = new Set(txIds);
  return {
    ...state,
    staff: [...state.staff.slice(0, at), member, ...state.staff.slice(at)],
    transactions: state.transactions.map((t) => (ids.has(t.id) && !t.staffId ? { ...t, staffId: member.id } : t)),
  };
}

export interface PaymentForm {
  staffId: string;
  amount: string;
  date: string;
  kind: StaffPaymentKind;
  method: PaymentMethod;
  /** Con PayPal: da quale conto escono i soldi. */
  sourceAccount: PaymentAccountId;
  /** Pacchetto E-3: evento collegato ('' = nessuno). */
  eventId: string;
  /** «Dettagli / causale». */
  notes: string;
}

/**
 * Pacchetto E-3: la scheda «Compenso» è una sola e si apre da Staff, dal report dell'evento e dalla Cassa.
 * `prefill` riempie i campi di partenza (es. l'evento); `suggestedAmount` è il resto da dividere dell'evento.
 */
export type StaffPaymentRequest =
  | {
      mode: 'new';
      prefill?: Partial<Pick<PaymentForm, 'staffId' | 'amount' | 'date' | 'method' | 'eventId' | 'notes'>>;
      suggestedAmount?: number;
    }
  | { mode: 'edit'; txId: string };
export type PaymentFormErrors = Partial<Record<'staffId' | 'amount' | 'date', MessageKey>>;

export function emptyPaymentForm(
  staffId: string,
  profile: AssociationProfile,
  today: string,
  staff: StaffMember[] = [],
): PaymentForm {
  return {
    staffId,
    amount: '',
    date: today,
    kind: staffDefaultKind(staff.find((s) => s.id === staffId)),
    method: 'Bonifico',
    sourceAccount: profile.paypalExpenseSourceAccount || 'banca',
    eventId: '',
    notes: '',
  };
}

export function validatePaymentForm(f: PaymentForm, staff: StaffMember[]): PaymentFormErrors {
  const errors: PaymentFormErrors = {};
  if (!staff.some((s) => s.id === f.staffId)) errors.staffId = 'staff.pay.staffError';
  const n = parseAmount(f.amount);
  if (!Number.isFinite(n) || n <= 0) errors.amount = 'staff.pay.amountError';
  if (!f.date || !parseToIsoDate(f.date)) errors.date = 'staff.pay.dateError';
  return errors;
}

function paymentDescription(name: string, kind: StaffPaymentKind, notes: string): string {
  const details = notes.trim();
  return `${name} - ${STAFF_PAYMENT_KIND_LABELS[kind] || 'Compenso'}${details ? ` (${details})` : ''}`;
}

/** Il movimento in cassa del compenso. */
export function paymentTransaction(f: PaymentForm, staff: StaffMember[]): Omit<CashTransaction, 'id'> {
  const member = staff.find((s) => s.id === f.staffId) as StaffMember;
  return {
    date: f.date,
    category: 'Staff',
    income: null,
    expense: Math.round(parseAmount(f.amount) * 100) / 100,
    method: f.method,
    accountId: f.method === 'Paypal' ? f.sourceAccount : undefined,
    staffId: member.id,
    staffPaymentKind: f.kind,
    relatedMemberName: member.name,
    relatedEventId: f.eventId || undefined,
    description: paymentDescription(member.name, f.kind, f.notes),
  };
}

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * «Dettagli / causale» di un compenso già registrato. Dal formato «Nome - Tipo (dettagli)»; per i vecchi tipi
 * «Servizi di guida» e «Progettazione» la vecchia dicitura resta nei dettagli. Altre descrizioni: tutte intere.
 */
export function paymentDetailsFrom(description: string, name: string): string {
  const current = Object.values(STAFF_PAYMENT_KIND_LABELS);
  const labels = [...current, ...LEGACY_STAFF_PAYMENT_LABELS, 'Compenso'];
  const re = new RegExp(`^${escapeRe(name.trim())} - (${labels.map(escapeRe).join('|')})(?: \\((.*)\\))?$`);
  const m = description.trim().match(re);
  if (!m) return description.trim();
  const inner = (m[2] || '').trim();
  if ((LEGACY_STAFF_PAYMENT_LABELS as readonly string[]).includes(m[1])) return inner ? `${m[1]} – ${inner}` : m[1];
  return inner;
}

/** Il modulo per modificare un compenso già registrato. */
export function paymentFormFrom(tx: CashTransaction, profile: AssociationProfile): PaymentForm {
  const name = tx.relatedMemberName || '';
  return {
    staffId: tx.staffId || '',
    amount: String(tx.expense ?? 0).replace('.', ','),
    date: parseToIsoDate(tx.date) || tx.date,
    kind: staffPaymentKindOf(tx),
    method: tx.method,
    sourceAccount: tx.accountId || profile.paypalExpenseSourceAccount || 'banca',
    eventId: tx.relatedEventId || '',
    notes: name ? paymentDetailsFrom(tx.description || '', name) : tx.description || '',
  };
}

/**
 * Il compenso modificato: cambiano solo i campi della scheda, il resto (ricevuta, giustificativo…) resta.
 * La descrizione si riscrive solo se cambiano collaboratore, tipo o dettagli.
 */
export function updatedPaymentTransaction(
  tx: CashTransaction,
  initial: PaymentForm,
  f: PaymentForm,
  staff: StaffMember[],
): CashTransaction {
  const fields = paymentTransaction(f, staff);
  const keepText = f.staffId === initial.staffId && f.kind === initial.kind && f.notes.trim() === initial.notes.trim();
  return { ...tx, ...fields, description: keepText ? tx.description : fields.description };
}

/** Totale dell'anno su cui si calcolano le soglie, contando anche il pagamento che si sta registrando. */
export function projectedCompensation(
  summary: StaffAnnualSummary | null,
  kind: StaffPaymentKind,
  amount: string,
): number {
  if (!summary) return 0;
  const n = parseAmount(amount);
  // Pacchetto E-3: conta solo il lavoro sportivo.
  const added = kind !== 'compenso_sportivo' || !Number.isFinite(n) || n <= 0 ? 0 : n;
  return Math.round((summary.cumulativeAnnualCompensation + added) * 100) / 100;
}

export function paymentWarning(total: number, th: StaffThresholdsConfig): 'irpef' | 'inps' | 'warning' | null {
  if (total > th.irpefExemption) return 'irpef';
  if (total > th.inpsExemption) return 'inps';
  if (total >= (th.inpsExemption * th.warningPercent) / 100) return 'warning';
  return null;
}

export interface ThresholdsForm {
  inps: string;
  irpef: string;
  warn: string;
}

export function thresholdsFormFor(th: StaffThresholdsConfig): ThresholdsForm {
  return { inps: String(th.inpsExemption), irpef: String(th.irpefExemption), warn: String(th.warningPercent) };
}

/** Stessi limiti di prima: INPS almeno 100 €, IRPEF almeno 500 €, preavviso tra 10 e 99 %. */
export function thresholdsFromForm(f: ThresholdsForm): StaffThresholdsConfig {
  const num = (s: string, fallback: number) => {
    const n = parseAmount(s);
    return Number.isFinite(n) && n !== 0 ? n : fallback;
  };
  return {
    inpsExemption: Math.max(100, num(f.inps, 5000)),
    irpefExemption: Math.max(500, num(f.irpef, 15000)),
    warningPercent: Math.min(99, Math.max(10, num(f.warn, 80))),
  };
}

/** Registro: tutti i pagamenti dello staff dal più recente, oppure quelli dell'anno di un collaboratore. */
export function filterStaffPayments(
  transactions: CashTransaction[],
  summaries: StaffAnnualSummary[],
  staffId: string,
): CashTransaction[] {
  const list =
    staffId === 'ALL'
      ? transactions.filter((t) => t.category === 'Staff' || Boolean(t.staffId))
      : (summaries.find((s) => s.member.id === staffId)?.transactions ?? []);
  return [...list].sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
}

export function legacyLinksFor(
  matches: LegacyStaffPaymentMatch[],
  selectedIds: string[],
): { transactionId: string; staffId: string; staffPaymentKind: StaffPaymentKind }[] {
  const chosen = new Set(selectedIds);
  return matches
    .filter((m) => chosen.has(m.transaction.id))
    .map((m) => ({ transactionId: m.transaction.id, staffId: m.staffMember.id, staffPaymentKind: m.inferredKind }));
}
