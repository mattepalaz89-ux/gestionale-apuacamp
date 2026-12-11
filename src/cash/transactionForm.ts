import type {
  AssociationProfile,
  BuiltInCashCategory,
  CashCategory,
  CashTransaction,
  Member,
  PaymentAccountId,
  PaymentMethod,
  StaffPaymentKind,
} from '../types';
import { formatCurrency, t, type MessageKey } from '../i18n';
import { readAmount, type FormErrors } from '../events/reportForms';
import { isValidCalendarYMD, parseToIsoDate } from '../utils/dates';

// Redesign tappa 2b-2a — modulo "Registra incasso / spesa" (CAS-18). Stesse regole del modulo di oggi.

export type TransactionKind = 'income' | 'expense';

const CATEGORY_KEYS: Record<BuiltInCashCategory, MessageKey> = {
  Evento: 'cash.categories.event',
  SummerCamp: 'cash.categories.summerCamp',
  Selva: 'cash.categories.selva',
  Tessere: 'cash.categories.cards',
  Staff: 'cash.categories.staff',
  'Tasse e Formalità': 'cash.categories.taxes',
  'Servizi esterni': 'cash.categories.services',
  'Acquisto Strumenti': 'cash.categories.tools',
  Gadget: 'cash.categories.gadget',
  Marketing: 'cash.categories.marketing',
  'Bandi e Fondi Pubbl': 'cash.categories.grants',
  'Donazioni enti': 'cash.categories.donations',
  Altro: 'cash.categories.other',
};

const METHOD_KEYS: Record<PaymentMethod, MessageKey> = {
  Bonifico: 'cash.methods.transfer',
  Contanti: 'cash.methods.cash',
  POS: 'cash.methods.pos',
  Bancomat: 'cash.methods.debit',
  Paypal: 'cash.methods.paypal',
  'Pagam Online': 'cash.methods.online',
};

/** Le 13 categorie di oggi, nello stesso ordine. */
export const CASH_CATEGORIES = Object.keys(CATEGORY_KEYS) as readonly BuiltInCashCategory[];
/** I 6 canali di oggi, nello stesso ordine. */
export const PAYMENT_METHODS = Object.keys(METHOD_KEYS) as readonly PaymentMethod[];

/** Nome leggibile; una categoria personalizzata si mostra com'è salvata. */
export function categoryName(c: CashCategory): string {
  const key = CATEGORY_KEYS[c as BuiltInCashCategory];
  return key ? t(key) : c;
}

export function methodName(m: PaymentMethod): string {
  const key = METHOD_KEYS[m];
  return key ? t(key) : m;
}

export interface TransactionFormValues {
  type: TransactionKind;
  /** ISO "YYYY-MM-DD". */
  date: string;
  amount: string;
  category: CashCategory;
  method: PaymentMethod;
  /** '' = conto deciso dalla regola di oggi. */
  accountId: PaymentAccountId | '';
  memberId: string;
  staffId: string;
  staffPaymentKind: StaffPaymentKind;
  relatedEventId: string;
  description: string;
}

/** Categoria e canale dell'ultimo movimento registrato (si ricordano nella stessa visita, come oggi). */
export interface LastChoice {
  category: CashCategory;
  method: PaymentMethod;
}

export function newTransactionForm(type: TransactionKind, today: string, last?: LastChoice): TransactionFormValues {
  return {
    type,
    date: today,
    amount: '',
    category: last?.category ?? 'Evento',
    method: last?.method ?? 'Bonifico',
    accountId: '',
    memberId: '',
    staffId: '',
    staffPaymentKind: 'compenso_sportivo',
    relatedEventId: '',
    description: '',
  };
}

/** Regola PayPal di oggi: le entrate vanno sul saldo PayPal, le uscite escono dal conto scelto nel profilo. */
function paypalAccount(type: TransactionKind, profile: AssociationProfile): PaymentAccountId {
  return type === 'expense' ? profile.paypalExpenseSourceAccount || 'banca' : 'paypal';
}

export function withType(v: TransactionFormValues, type: TransactionKind, profile: AssociationProfile): TransactionFormValues {
  return { ...v, type, accountId: v.method === 'Paypal' ? paypalAccount(type, profile) : v.accountId };
}

export function withMethod(v: TransactionFormValues, method: PaymentMethod, profile: AssociationProfile): TransactionFormValues {
  return { ...v, method, accountId: method === 'Paypal' ? paypalAccount(v.type, profile) : '' };
}

export function showAccountField(v: TransactionFormValues, profile: AssociationProfile): boolean {
  return v.method === 'Paypal' || (profile.customPaymentAccounts?.length ?? 0) > 0;
}

/** Il conto che il menu mostra quando non se n'è scelto uno. */
export function shownAccountId(v: TransactionFormValues, profile: AssociationProfile): PaymentAccountId {
  if (v.accountId) return v.accountId;
  if (v.method === 'Paypal') return paypalAccount(v.type, profile);
  return v.method === 'Contanti' ? 'cassa' : 'banca';
}

export function isIsoDate(date: string): boolean {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  return Boolean(m && isValidCalendarYMD(Number(m[1]), Number(m[2]), Number(m[3])));
}

export function validateTransaction(v: TransactionFormValues): FormErrors<'amount' | 'description' | 'date'> {
  const errors: FormErrors<'amount' | 'description' | 'date'> = {};
  if (!(readAmount(v.amount) > 0)) errors.amount = 'cash.errors.amount';
  if (!v.description.trim()) errors.description = 'cash.errors.description';
  if (!isIsoDate(v.date)) errors.date = 'cash.errors.date';
  return errors;
}

/** Il movimento da salvare: gli stessi campi che scriveva `handleCreateTransaction`. */
export function transactionFromForm(
  v: TransactionFormValues,
  members: Member[],
  profile: AssociationProfile,
): Omit<CashTransaction, 'id'> {
  const amount = readAmount(v.amount);
  const member = v.memberId ? members.find((m) => m.id === v.memberId) : undefined;
  const staffLinked = v.category === 'Staff' && Boolean(v.staffId);
  return {
    date: v.date,
    category: v.category,
    method: v.method,
    accountId: v.method === 'Paypal' ? v.accountId || paypalAccount(v.type, profile) : v.accountId || undefined,
    memberId: v.memberId || undefined,
    relatedMemberName: member ? member.childName : undefined,
    staffId: staffLinked ? v.staffId : undefined,
    staffPaymentKind: staffLinked ? v.staffPaymentKind : undefined,
    relatedEventId: v.relatedEventId || undefined,
    income: v.type === 'income' ? amount : null,
    expense: v.type === 'expense' ? amount : null,
    description: v.description.trim(),
  };
}

// Redesign tappa 2b-2c — modifica nello stesso pannello (scelta 20).

/** Il modulo di modifica di un movimento salvato (stesse regole della finestra di modifica di oggi). */
export function transactionFormFrom(tx: CashTransaction, profile: AssociationProfile): TransactionFormValues {
  const type: TransactionKind = (tx.income ?? 0) > 0 ? 'income' : 'expense';
  const amount = type === 'income' ? tx.income : tx.expense;
  return {
    type,
    date: parseToIsoDate(tx.date) || tx.date,
    amount: String(amount || 0).replace('.', ','),
    category: tx.category,
    method: tx.method,
    accountId: tx.accountId || (tx.method === 'Paypal' ? paypalAccount(type, profile) : ''),
    memberId: tx.memberId || '',
    staffId: tx.staffId || '',
    staffPaymentKind: tx.staffPaymentKind || 'compenso_sportivo',
    relatedEventId: tx.relatedEventId || '',
    description: tx.description,
  };
}

/**
 * Il movimento modificato: cambiano solo i campi del modulo, gli altri (giustificativo, rata ricorrente,
 * ricevuta…) restano. Il nome della persona resta finché non si cambia il socio.
 */
export function transactionUpdatedFromForm(
  tx: CashTransaction,
  v: TransactionFormValues,
  members: Member[],
  profile: AssociationProfile,
): CashTransaction {
  const fields = transactionFromForm(v, members, profile);
  const memberUnchanged = v.memberId === (tx.memberId || '');
  return {
    ...tx,
    ...fields,
    relatedMemberName: fields.relatedMemberName ?? (memberUnchanged ? tx.relatedMemberName : undefined),
  };
}

export function savedMessage(tx: Pick<CashTransaction, 'income' | 'expense'>): string {
  return tx.income !== null && tx.income > 0
    ? t('cash.saved.income', { amount: formatCurrency(tx.income) })
    : t('cash.saved.expense', { amount: formatCurrency(tx.expense ?? 0) });
}
