import {
  CashTransaction,
  CashCategory,
  EventItem,
  EventBooking,
  Member,
  EventDiscountType,
  ReceiptLineItem,
  PaymentMethod,
  BuiltInPaymentAccountId,
  PaymentAccountId,
  PaymentAccountsMap,
  CustomPaymentAccount,
} from '../types';
import { compareIsoDates, currentYear } from './dates';

export const DEFAULT_PAYMENT_ACCOUNTS: Record<PaymentMethod, BuiltInPaymentAccountId> = {
  Bonifico: 'banca',
  POS: 'banca',
  Bancomat: 'banca',
  'Pagam Online': 'banca',
  Paypal: 'paypal',
  Contanti: 'cassa',
};

export interface CalculateCashTotalsOptions {
  initialPaypal?: number;
  paymentAccounts?: PaymentAccountsMap;
  paypalExpenseSourceAccount?: PaymentAccountId;
  customPaymentAccounts?: CustomPaymentAccount[];
}

export interface CustomAccountBalanceSummary {
  id: string;
  name: string;
  initialBalance: number;
  income: number;
  expense: number;
  currentBalance: number;
}

/**
 * Determina in modo robusto a quale conto appartiene un movimento (`'banca'`, `'paypal'`, `'cassa'` o ID conto personalizzato):
 * 1. Se `tx.accountId` è esplicitato sul movimento (es. scelta dello strumento usato dentro PayPal per un'uscita), usa `tx.accountId`.
 * 2. Altrimenti confronta `tx.method.trim().toLowerCase()` usando la mappa configurabile `paymentAccounts`
 *    (di default: Contanti -> 'cassa', Paypal -> 'paypal', Bonifico/POS/Bancomat/Pagam Online -> 'banca').
 */
export function resolveTransactionAccountId(
  tx: CashTransaction,
  options?: CalculateCashTotalsOptions
): PaymentAccountId {
  if (tx.accountId && tx.accountId.trim()) {
    return tx.accountId.trim();
  }

  const rawMethod = (tx.method || '').trim();
  const lowerMethod = rawMethod.toLowerCase();
  const map = options?.paymentAccounts;

  if (map) {
    for (const [k, targetAcc] of Object.entries(map)) {
      if (targetAcc && k.trim().toLowerCase() === lowerMethod) {
        if (
          lowerMethod === 'paypal' &&
          (tx.expense || 0) > 0 &&
          !(tx.income && tx.income > 0) &&
          options?.paypalExpenseSourceAccount
        ) {
          return options.paypalExpenseSourceAccount;
        }
        return targetAcc;
      }
    }
  }

  if (lowerMethod === 'contanti' || lowerMethod === 'cassa' || lowerMethod === 'cash') {
    return 'cassa';
  }

  if (lowerMethod === 'paypal') {
    const isExpense = (tx.expense || 0) > 0 && !(tx.income && tx.income > 0);
    if (isExpense && options?.paypalExpenseSourceAccount) {
      return options.paypalExpenseSourceAccount;
    }
    return 'paypal';
  }

  return 'banca';
}

export interface MonthlyCashFlow {
  monthKey: string; // e.g. "2026-01"
  monthLabel: string; // e.g. "Gennaio 2026"
  income: number;
  expense: number;
  net: number;
}

export interface CategorySummary {
  category: CashCategory;
  totalIncome: number;
  totalExpense: number;
  count: number;
}

export function formatEuro(amount: number | null | undefined): string {
  if (amount === null || amount === undefined || isNaN(amount)) return '€ 0,00';
  return new Intl.NumberFormat('it-IT', {
    style: 'currency',
    currency: 'EUR',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount);
}

export function parseAmount(val: string | number | null | undefined): number {
  if (val === null || val === undefined) return 0;
  if (typeof val === 'number') {
    return isNaN(val) ? 0 : Math.round(val * 100) / 100;
  }

  let s = String(val)
    .trim()
    .replace(/[€$£\s\u00A0]/g, '')
    .replace(/^(EUR|euro)/i, '')
    .trim();

  if (!s) return 0;

  // Handle accounting parentheses for negative numbers e.g. "(120,00)" -> "-120,00"
  if (/^\(.*\)$/.test(s)) {
    s = '-' + s.slice(1, -1);
  }

  // Keep only digits, '+', '-', '.', ','
  s = s.replace(/[^0-9.,+-]/g, '');
  if (!s || s === '-' || s === '+') return 0;

  const lastComma = s.lastIndexOf(',');
  const lastDot = s.lastIndexOf('.');

  if (lastComma !== -1 && lastDot !== -1) {
    // Both '.' and ',' are present: whichever comes last is the decimal separator
    if (lastComma > lastDot) {
      // Italian / European format: "1.203,50" -> "1203.50"
      s = s.replace(/\./g, '').replace(/,/g, '.');
    } else {
      // English / SheetJS format: "1,203.50" -> "1203.50"
      s = s.replace(/,/g, '');
    }
  } else if (lastComma !== -1) {
    const commaCount = (s.match(/,/g) || []).length;
    if (commaCount > 1) {
      // Multiple commas e.g. "1,200,000" -> thousands separators
      s = s.replace(/,/g, '');
    } else {
      // Single comma e.g. "1203,00" or "20,5" -> Italian decimal separator
      s = s.replace(',', '.');
    }
  } else if (lastDot !== -1) {
    const dotCount = (s.match(/\./g) || []).length;
    if (dotCount > 1) {
      // Multiple dots e.g. "1.200.000" -> thousands separators
      s = s.replace(/\./g, '');
    } else {
      // Single dot:
      // - "1203.00", "1203.5", "20.50" -> 1 or 2 digits after dot -> decimal point!
      // - "1.200" (1-3 digits before dot, exactly 3 digits after dot, not starting with 0) -> Italian thousands separator
      const parts = s.split('.');
      const intPart = parts[0].replace(/^[+-]/, '');
      const fracPart = parts[1] || '';
      if (fracPart.length === 3 && intPart.length >= 1 && intPart.length <= 3 && intPart !== '0') {
        s = s.replace('.', '');
      }
    }
  }

  const num = parseFloat(s);
  return isNaN(num) ? 0 : Math.round(num * 100) / 100;
}

const round2 = (n: number) => Math.round(n * 100) / 100;

export function calculateCashTotals(
  transactions: CashTransaction[],
  initialFund: number = 0,
  initialBank: number = 0,
  initialCash: number = 0,
  options?: CalculateCashTotalsOptions
) {
  const initialPaypal = options?.initialPaypal || 0;
  const customAccounts = options?.customPaymentAccounts || [];
  const customAccMap = new Map<string, CustomAccountBalanceSummary>();

  let customInitialTotal = 0;
  for (const ca of customAccounts) {
    const initBal = round2(Number(ca.initialBalance) || 0);
    customInitialTotal += initBal;
    customAccMap.set(ca.id, {
      id: ca.id,
      name: ca.name,
      initialBalance: initBal,
      income: 0,
      expense: 0,
      currentBalance: initBal,
    });
  }

  let totalIncome = 0;
  let totalExpense = 0;
  let bankIncome = 0;
  let bankExpense = 0;
  let cashIncome = 0;
  let cashExpense = 0;
  let paypalIncome = 0;
  let paypalExpense = 0;

  for (const t of transactions) {
    const inc = t.income || 0;
    const exp = t.expense || 0;
    totalIncome += inc;
    totalExpense += exp;

    const accountId = resolveTransactionAccountId(t, options);

    if (accountId === 'cassa') {
      cashIncome += inc;
      cashExpense += exp;
    } else if (accountId === 'paypal') {
      paypalIncome += inc;
      paypalExpense += exp;
    } else if (accountId === 'banca') {
      bankIncome += inc;
      bankExpense += exp;
    } else if (customAccMap.has(accountId)) {
      const entry = customAccMap.get(accountId)!;
      entry.income = round2(entry.income + inc);
      entry.expense = round2(entry.expense + exp);
      entry.currentBalance = round2(entry.initialBalance + entry.income - entry.expense);
    } else {
      // Fallback to bank if a custom account was deleted
      bankIncome += inc;
      bankExpense += exp;
    }
  }

  totalIncome = round2(totalIncome);
  totalExpense = round2(totalExpense);
  bankIncome = round2(bankIncome);
  bankExpense = round2(bankExpense);
  cashIncome = round2(cashIncome);
  cashExpense = round2(cashExpense);
  paypalIncome = round2(paypalIncome);
  paypalExpense = round2(paypalExpense);

  const hasComponentFunds =
    initialBank !== 0 ||
    initialCash !== 0 ||
    initialPaypal !== 0 ||
    customInitialTotal !== 0;

  // Fase 4.4: initialFund è sempre la somma dei saldi iniziali (banca + cassa + paypal + eventuali conti extra)
  const effectiveInitialFund = hasComponentFunds
    ? round2(initialBank + initialCash + initialPaypal + customInitialTotal)
    : round2(initialFund);

  const netBalance = round2(totalIncome - totalExpense);
  const currentBank = round2(initialBank + (bankIncome - bankExpense));
  const currentCash = round2(initialCash + (cashIncome - cashExpense));
  const currentPaypal = round2(initialPaypal + (paypalIncome - paypalExpense));
  const customAccountBalances = Array.from(customAccMap.values());
  const currentTotal = round2(effectiveInitialFund + netBalance);

  return {
    initialFund: effectiveInitialFund,
    initialBank: round2(initialBank),
    initialCash: round2(initialCash),
    initialPaypal: round2(initialPaypal),
    totalIncome,
    totalExpense,
    netBalance,
    bankIncome,
    bankExpense,
    cashIncome,
    cashExpense,
    paypalIncome,
    paypalExpense,
    currentTotal,
    currentBank,
    currentCash,
    currentPaypal,
    customAccountBalances,
  };
}

const MONTH_NAMES_IT = [
  'Gennaio', 'Febbraio', 'Marzo', 'Aprile', 'Maggio', 'Giugno',
  'Luglio', 'Agosto', 'Settembre', 'Ottobre', 'Novembre', 'Dicembre'
];

export function calculateMonthlyCashFlow(transactions: CashTransaction[]): MonthlyCashFlow[] {
  const map = new Map<string, { income: number; expense: number }>();

  for (const t of transactions) {
    if (!t.date) continue;
    // Normalize date: support "YYYY-MM-DD" or "DD/MM/YYYY" or "DD mes/YY"
    let year = currentYear();
    let monthIndex = 0;

    if (t.date.includes('-')) {
      const parts = t.date.split('-');
      year = parseInt(parts[0], 10) || currentYear();
      monthIndex = (parseInt(parts[1], 10) || 1) - 1;
    } else if (t.date.includes('/')) {
      const parts = t.date.split('/');
      monthIndex = (parseInt(parts[1], 10) || 1) - 1;
      year = parts[2] ? (parseInt(parts[2], 10) < 100 ? 2000 + parseInt(parts[2], 10) : parseInt(parts[2], 10)) : currentYear();
    } else {
      // Fallback
      monthIndex = 0;
    }

    const key = `${year}-${String(monthIndex + 1).padStart(2, '0')}`;
    const curr = map.get(key) || { income: 0, expense: 0 };
    curr.income += t.income || 0;
    curr.expense += t.expense || 0;
    map.set(key, curr);
  }

  // Ensure chronological order for 2026 months Jan-Oct at minimum
  const result: MonthlyCashFlow[] = [];
  const sortedKeys = Array.from(map.keys()).sort();

  for (const key of sortedKeys) {
    const [yearStr, monthStr] = key.split('-');
    const mIdx = parseInt(monthStr, 10) - 1;
    const data = map.get(key)!;
    result.push({
      monthKey: key,
      monthLabel: `${MONTH_NAMES_IT[mIdx] || monthStr} ${yearStr}`,
      income: data.income,
      expense: data.expense,
      net: data.income - data.expense,
    });
  }

  return result;
}

export function calculateCategoryBreakdown(transactions: CashTransaction[]): {
  incomeCategories: CategorySummary[];
  expenseCategories: CategorySummary[];
} {
  const map = new Map<CashCategory, { income: number; expense: number; count: number }>();

  for (const t of transactions) {
    const entry = map.get(t.category) || { income: 0, expense: 0, count: 0 };
    entry.income += t.income || 0;
    entry.expense += t.expense || 0;
    entry.count += 1;
    map.set(t.category, entry);
  }

  const incomeCategories: CategorySummary[] = [];
  const expenseCategories: CategorySummary[] = [];

  for (const [cat, data] of map.entries()) {
    if (data.income > 0) {
      incomeCategories.push({
        category: cat,
        totalIncome: data.income,
        totalExpense: data.expense,
        count: data.count,
      });
    }
    if (data.expense > 0) {
      expenseCategories.push({
        category: cat,
        totalIncome: data.income,
        totalExpense: data.expense,
        count: data.count,
      });
    }
  }

  incomeCategories.sort((a, b) => b.totalIncome - a.totalIncome);
  expenseCategories.sort((a, b) => b.totalExpense - a.totalExpense);

  return { incomeCategories, expenseCategories };
}

export function isMemberFormEmailSent(
  member: Pick<Member, 'signedFormEmailSent' | 'signedFormSentAt'>
): boolean {
  if (typeof member.signedFormEmailSent === 'boolean') {
    return member.signedFormEmailSent;
  }
  return Boolean(member.signedFormSentAt && member.signedFormSentAt.trim().length > 0);
}

export function calculateEventFinancials(
  event: EventItem,
  bookings: EventBooking[],
  transactions: CashTransaction[] = []
) {
  const eventBookings = bookings.filter((b) => b.eventId === event.id);
  const confirmedCount = eventBookings.filter((b) => b.confirmed).length;

  let bookingsCollected = 0;
  let totalPending = 0;

  for (const b of eventBookings) {
    if (b.confirmed) {
      const paid = (b.isDepositPaid ? b.depositAmount : 0) + (b.isBalancePaid ? b.balanceAmount : 0);
      bookingsCollected += paid;
      totalPending += Math.max(0, b.totalPrice - paid);
    }
  }

  // Movimenti di cassa associati a questo evento (relatedEventId === event.id)
  const eventTransactions = transactions.filter((tx) => tx.relatedEventId === event.id);

  // Eventuali entrate extra collegate direttamente all'evento dal flusso di cassa (senza bookingId per non duplicare le quote iscrizione già contate nei booking)
  const extraEventIncomes = eventTransactions.filter(
    (tx) => (tx.income || 0) > 0 && !tx.bookingId
  );
  const extraIncomeTotal = round2(
    extraEventIncomes.reduce((sum, tx) => sum + (tx.income || 0), 0)
  );

  const totalCollected = round2(bookingsCollected + extraIncomeTotal);

  // Costi vivi sostenuti per l'evento (esclusi i compensi staff che vanno nel conto spese staff)
  const eventExpenseTransactions = eventTransactions.filter(
    (tx) => (tx.expense || 0) > 0 && tx.category !== 'Staff' && !tx.staffId
  );
  const totalSustainedCosts = round2(
    eventExpenseTransactions.reduce((sum, tx) => sum + (tx.expense || 0), 0)
  );

  // Compensi individuali erogati/registrati allo staff per questo evento
  const eventStaffTransactions = eventTransactions.filter(
    (tx) => (tx.expense || 0) > 0 && (tx.category === 'Staff' || Boolean(tx.staffId))
  );
  const totalStaffPaid = round2(
    eventStaffTransactions.reduce((sum, tx) => sum + (tx.expense || 0), 0)
  );

  // Quota che resta nel fondo cassa dell'associazione (solo visualizzazione, non genera movimenti in cassa)
  const hasCustomReserve =
    typeof event.customReserveFund === 'number' && Number.isFinite(event.customReserveFund);
  const reserveFund = hasCustomReserve
    ? round2(Math.max(0, event.customReserveFund!))
    : 0;

  const targetStaff = event.targetStaffCount || 3;
  const benchmarkCost = totalSustainedCosts;

  // Quanto resta per il compenso complessivo allo staff (tolti i costi evento e la quota fondo cassa ASD)
  const netToDivide = round2(Math.max(0, totalCollected - totalSustainedCosts - reserveFund));

  // Quanto resta ancora da assegnare allo staff al netto dei compensi individuali già registrati per l'evento
  const remainingStaffBudget = round2(netToDivide - totalStaffPaid);

  // Quanto resta effettivamente in cassa all'associazione da questo evento (Incasso - Costi Evento - Compensi Staff erogati)
  const actualAssociationRemainder = round2(
    totalCollected - totalSustainedCosts - totalStaffPaid
  );

  const perStaffShare = targetStaff > 0 ? round2(netToDivide / targetStaff) : 0;

  return {
    totalBookings: eventBookings.length,
    confirmedCount,
    bookingsCollected: round2(bookingsCollected),
    extraIncomeTotal,
    totalCollected,
    totalPending: round2(totalPending),
    benchmarkCost,
    totalSustainedCosts,
    eventExpenseTransactions,
    eventStaffTransactions,
    totalStaffPaid,
    reserveFund,
    hasCustomReserve,
    netToDivide,
    remainingStaffBudget,
    actualAssociationRemainder,
    perStaffShare,
    targetStaff,
  };
}

// ============================================================================
// SORTING SOCI & TESSERE (A->Z / Z->A PER INTESTAZIONE TABELLA)
// ============================================================================

export type MemberSortField =
  | 'childName'
  | 'childFiscalCode'
  | 'parentName'
  | 'parentEmail'
  | 'group'
  | 'membershipCardNumber'
  | 'insuranceType'
  | 'cardValidityType'
  | 'expiryDate'
  | 'voucherBalance'
  | 'isPaid';

export type SortDirection = 'asc' | 'desc';

function parseSortableDateVal(dateStr?: string): number {
  if (!dateStr) return 0;
  const s = dateStr.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) {
    return new Date(s).getTime() || 0;
  }
  const m = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/);
  if (m) {
    return new Date(Number(m[3]), Number(m[2]) - 1, Number(m[1])).getTime() || 0;
  }
  return 0;
}

const GROUP_ORDER: Record<string, number> = {
  '3-6': 1,
  '6-11': 2,
  '11-14': 3,
};

const INSURANCE_ORDER: Record<string, number> = {
  Base: 1,
  Summer: 2,
  Gold: 3,
  Platinum: 4,
};

export function sortMembersList(
  members: Member[],
  field: MemberSortField,
  direction: SortDirection = 'asc',
  /** Pacchetto E-2: credito dei buoni regalo per socio (per l'ordine «Buono»). */
  voucherCredits: Record<string, number> = {}
): Member[] {
  const factor = direction === 'asc' ? 1 : -1;
  return [...members].sort((a, b) => {
    let cmp = 0;
    switch (field) {
      case 'childName':
        cmp = (a.childName || '').localeCompare(b.childName || '', 'it', {
          sensitivity: 'base',
        });
        break;
      case 'childFiscalCode':
        cmp = (a.childFiscalCode || '').localeCompare(b.childFiscalCode || '', 'it', {
          sensitivity: 'base',
        });
        break;
      case 'parentName':
        cmp = (a.parentName || '').localeCompare(b.parentName || '', 'it', {
          sensitivity: 'base',
        });
        break;
      case 'parentEmail':
        cmp = (a.parentEmail || '').localeCompare(b.parentEmail || '', 'it', {
          sensitivity: 'base',
        });
        break;
      case 'group':
        cmp = (GROUP_ORDER[a.group] || 99) - (GROUP_ORDER[b.group] || 99);
        break;
      case 'membershipCardNumber':
        cmp = (a.membershipCardNumber || '').localeCompare(
          b.membershipCardNumber || '',
          'it',
          { numeric: true, sensitivity: 'base' }
        );
        break;
      case 'insuranceType':
        cmp =
          (INSURANCE_ORDER[a.insuranceType] || 0) -
          (INSURANCE_ORDER[b.insuranceType] || 0);
        break;
      case 'cardValidityType':
        cmp = (a.cardValidityType || 'solare').localeCompare(
          b.cardValidityType || 'solare',
          'it'
        );
        break;
      case 'expiryDate':
        cmp = parseSortableDateVal(a.expiryDate) - parseSortableDateVal(b.expiryDate);
        break;
      case 'voucherBalance':
        cmp = (voucherCredits[a.id] || 0) - (voucherCredits[b.id] || 0);
        break;
      case 'isPaid':
        cmp = (a.isPaid ? 1 : 0) - (b.isPaid ? 1 : 0);
        break;
      default:
        cmp = 0;
    }
    if (cmp === 0) {
      return (a.childName || '').localeCompare(b.childName || '', 'it', {
        sensitivity: 'base',
      });
    }
    return cmp * factor;
  });
}

// ============================================================================
// SCONTI EVENTO (QUOTA FISSA € O PERCENTUALE %) + BUONI SPESA & DICITURE SALVABILI
// ============================================================================

export const DEFAULT_SAVED_DISCOUNT_LABELS: string[] = [
  'Riduzione fascia ISEE agevolata',
  'Quota coperta da Comune / Ente Pubblico',
  'Contributo coperto da Associazione Partner / Fondazione',
  'Sconto Fratelli / Sorelle iscritti',
  'Borsa Sportiva / Fondo Solidarietà ASD',
];

export function mergeSavedDiscountLabels(
  existingLabels: string[] | undefined,
  newLabel?: string
): string[] {
  const base =
    existingLabels && existingLabels.length > 0
      ? [...existingLabels]
      : [...DEFAULT_SAVED_DISCOUNT_LABELS];
  const trimmed = (newLabel || '').trim();
  if (!trimmed) return base;
  const alreadyPresent = base.some((l) => l.trim().toLowerCase() === trimmed.toLowerCase());
  if (!alreadyPresent) {
    return [trimmed, ...base];
  }
  return base;
}

export function calculateDiscountedEventPrice(params: {
  basePrice: number;
  discountType?: EventDiscountType;
  discountValue?: number;
  voucherUsed?: number;
}): {
  basePrice: number;
  discountAmount: number;
  afterDiscountPrice: number;
  voucherApplied: number;
  finalNetPrice: number;
} {
  const base = Math.max(0, round2(params.basePrice || 0));
  const dType = params.discountType || 'none';
  const dVal = Math.max(0, Number(params.discountValue) || 0);

  let discountAmount = 0;
  if (dType === 'fixed') {
    discountAmount = Math.min(base, round2(dVal));
  } else if (dType === 'percent') {
    const pct = Math.min(100, dVal);
    discountAmount = round2((base * pct) / 100);
  }

  const afterDiscountPrice = Math.max(0, round2(base - discountAmount));
  const rawVoucher = Math.max(0, round2(params.voucherUsed || 0));
  const voucherApplied = Math.min(afterDiscountPrice, rawVoucher);
  const finalNetPrice = Math.max(0, round2(afterDiscountPrice - voucherApplied));

  return {
    basePrice: base,
    discountAmount,
    afterDiscountPrice,
    voucherApplied,
    finalNetPrice,
  };
}

export function calculateMultiItemReceiptTotals(params: {
  items: ReceiptLineItem[];
  discountType?: EventDiscountType;
  discountValue?: number;
  voucherUsed?: number;
}): {
  enabledItems: ReceiptLineItem[];
  grossTotal: number;
  discountAmount: number;
  voucherApplied: number;
  netTotal: number;
} {
  const enabledItems = (params.items || []).filter((i) => i.enabled);
  const grossTotal = round2(
    enabledItems.reduce((sum, item) => sum + (Number(item.amount) || 0), 0)
  );
  const calc = calculateDiscountedEventPrice({
    basePrice: grossTotal,
    discountType: params.discountType,
    discountValue: params.discountValue,
    voucherUsed: params.voucherUsed,
  });

  return {
    enabledItems,
    grossTotal: calc.basePrice,
    discountAmount: calc.discountAmount,
    voucherApplied: calc.voucherApplied,
    netTotal: calc.finalNetPrice,
  };
}

export type CashSortField =
  | 'date'
  | 'category'
  | 'description'
  | 'method'
  | 'income'
  | 'expense'
  | 'amount'
  | 'type';

export type CashSortDirection = 'asc' | 'desc';

const itCollator = new Intl.Collator('it', {
  sensitivity: 'base',
  numeric: true,
});

/**
 * Pure comparator helper for sorting Libro Cassa transactions chronologically, alphabetically (A->Z / Z->A),
 * by movement type (Entrata / Uscita), or by amount.
 */
export function sortCashTransactions(
  transactions: CashTransaction[],
  field: CashSortField = 'date',
  direction: CashSortDirection = 'desc'
): CashTransaction[] {
  const dir = direction === 'asc' ? 1 : -1;

  return [...transactions].sort((a, b) => {
    let cmp = 0;

    switch (field) {
      case 'date': {
        cmp = compareIsoDates(a.date, b.date) * dir;
        break;
      }
      case 'category': {
        cmp = itCollator.compare(a.category || '', b.category || '') * dir;
        break;
      }
      case 'description': {
        cmp = itCollator.compare(a.description || '', b.description || '') * dir;
        break;
      }
      case 'method': {
        cmp = itCollator.compare(a.method || '', b.method || '') * dir;
        break;
      }
      case 'type': {
        // Entrata vs Uscita ('Entrata' < 'Uscita' in A->Z)
        const typeA = (a.income || 0) > 0 ? 'Entrata' : 'Uscita';
        const typeB = (b.income || 0) > 0 ? 'Entrata' : 'Uscita';
        cmp = itCollator.compare(typeA, typeB) * dir;
        break;
      }
      case 'income': {
        const incA = a.income || 0;
        const incB = b.income || 0;
        const hasIncA = incA > 0;
        const hasIncB = incB > 0;
        // Keep rows that actually have an income above rows that are pure expenses
        if (hasIncA !== hasIncB) {
          return hasIncA ? -1 : 1;
        }
        cmp = (incA - incB) * dir;
        break;
      }
      case 'expense': {
        const expA = a.expense || 0;
        const expB = b.expense || 0;
        const hasExpA = expA > 0;
        const hasExpB = expB > 0;
        // Keep rows that actually have an expense above rows that are pure incomes
        if (hasExpA !== hasExpB) {
          return hasExpA ? -1 : 1;
        }
        cmp = (expA - expB) * dir;
        break;
      }
      case 'amount': {
        const amtA = (a.income || 0) > 0 ? a.income || 0 : a.expense || 0;
        const amtB = (b.income || 0) > 0 ? b.income || 0 : b.expense || 0;
        cmp = (amtA - amtB) * dir;
        break;
      }
    }

    if (cmp !== 0) return cmp;

    // Tie-breakers: chronological date, then alphabetical description
    const dateTie = compareIsoDates(a.date, b.date) * (field === 'date' ? dir : -1);
    if (dateTie !== 0) return dateTie;

    return itCollator.compare(a.description || '', b.description || '');
  });
}

