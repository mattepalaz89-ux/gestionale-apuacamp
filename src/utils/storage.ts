import {
  AppState,
  AssociationProfile,
  AssociationRole,
  AssemblyMeeting,
  Member,
  MemberCardRecord,
  RecurringExpensePlan,
  ArchivedFiscalYear,
  CashTransaction,
  EventBooking,
  IssuedReceipt,
  GiftVoucher,
} from '../types';
import {
  INITIAL_ASSOCIATION_PROFILE,
  INITIAL_CASH_SUMMARY,
  INITIAL_MEMBERS,
  INITIAL_TRANSACTIONS,
  INITIAL_BOOKINGS,
  INITIAL_GADGET_ORDERS,
  INITIAL_ARCHIVED_YEARS,
  INITIAL_STAFF,
  INITIAL_EVENTS,
  INITIAL_GADGETS,
  INITIAL_ROLES,
  INITIAL_ASSEMBLIES,
  INITIAL_GRANTS,
} from '../data/initialData';
import { calculateCashTotals } from './finance';
import { saveLocalSnapshot } from './localDb';
import { newId } from './ids';
import { currentYear, todayIso } from './dates';
import { approvalAssemblyDates, approvalAssemblyTitle } from './assemblies';
import {
  CURRENT_SCHEMA_VERSION,
  DEFAULT_ASSOCIATION_ID,
  deriveAssociationId,
  generateAssociationId,
  migrateState,
} from './migrations';
import { releaseVoucherUses, restoreVoucherUses, type RemovedVoucherUse } from '../vouchers/giftVouchers';

export type { AppState };
export { CURRENT_SCHEMA_VERSION, DEFAULT_ASSOCIATION_ID, deriveAssociationId, migrateState };

export function createDefaultAppState(activeYear = currentYear()): AppState {
  const profile: AssociationProfile = {
    ...INITIAL_ASSOCIATION_PROFILE,
    activeYear,
    // ID univoco per ogni nuova associazione (mai lo stesso segnaposto per tutte)
    associationId: generateAssociationId(),
  };
  return migrateState(
    {
      schemaVersion: CURRENT_SCHEMA_VERSION,
      version: 1,
      updatedAt: '',
      updatedBy: 'local',
      profile,
      initialFund: INITIAL_CASH_SUMMARY.initialFund,
      initialFundBank: INITIAL_CASH_SUMMARY.initialFundBank,
      initialFundCash: INITIAL_CASH_SUMMARY.initialFundCash,
      members: [...INITIAL_MEMBERS],
      transactions: [...INITIAL_TRANSACTIONS],
      recurringExpenses: [],
      events: [...INITIAL_EVENTS],
      bookings: [...INITIAL_BOOKINGS],
      gadgets: [...INITIAL_GADGETS],
      gadgetOrders: [...INITIAL_GADGET_ORDERS],
      staff: [...INITIAL_STAFF],
      staffPayments: [],
      roles: [...INITIAL_ROLES],
      assemblies: [...INITIAL_ASSEMBLIES],
      grants: [...INITIAL_GRANTS],
      archivedYears: [...INITIAL_ARCHIVED_YEARS],
      receipts: [],
    },
    activeYear
  );
}

export function resetToEmpty2027(
  _userEmail?: string | null,
  activeYear = currentYear()
): AppState {
  return createDefaultAppState(activeYear);
}

export function hydrateAppState(
  parsed?: Partial<AppState> & {
    governanceRoles?: AssociationRole[];
    recurringPlans?: RecurringExpensePlan[];
  } | null,
  fallbackYear = currentYear()
): AppState {
  if (!parsed || typeof parsed !== 'object') {
    return createDefaultAppState(fallbackYear);
  }
  return migrateState(parsed, fallbackYear);
}

/**
 * Increments the optimistic concurrency `version` counter (using `floorVersion` if higher than `state.version`)
 * and records `updatedAt` and `updatedBy`.
 */
export function bumpStateVersion(
  state: AppState,
  userEmail?: string | null,
  floorVersion?: number
): AppState {
  const currentVersion =
    typeof state.version === 'number' && Number.isFinite(state.version) && state.version >= 1
      ? Math.floor(state.version)
      : 1;
  const safeFloor =
    typeof floorVersion === 'number' && Number.isFinite(floorVersion) && floorVersion >= 1
      ? Math.floor(floorVersion)
      : 0;
  const baseVersion = Math.max(currentVersion, safeFloor);
  const cleanEmail = (userEmail || '').trim().toLowerCase() || state.updatedBy || 'local';
  const safeSchemaVersion =
    typeof state.schemaVersion === 'number' &&
    Number.isFinite(state.schemaVersion) &&
    state.schemaVersion > CURRENT_SCHEMA_VERSION
      ? Math.floor(state.schemaVersion)
      : CURRENT_SCHEMA_VERSION;
  return {
    ...state,
    schemaVersion: safeSchemaVersion,
    version: baseVersion + 1,
    updatedAt: new Date().toISOString(),
    updatedBy: cleanEmail,
  };
}

/**
 * Synchronous initial state loader (never reads from shared localStorage keys).
 * Per-account IndexedDB snapshots are loaded asynchronously via `loadLocalSnapshot(email)` in `localDb.ts`.
 */
export function loadAppState(
  _userEmail?: string | null,
  activeYear = currentYear()
): AppState {
  return createDefaultAppState(activeYear);
}

/**
 * Persists an account-scoped snapshot into IndexedDB (never into localStorage, and never into a global key).
 */
export function saveAppState(state: AppState, userEmail?: string | null): void {
  if (!userEmail || !userEmail.trim()) return;
  void saveLocalSnapshot(userEmail.trim().toLowerCase(), state);
}

/**
 * Counts user-populated operational records (members, transactions, bookings, gadgetOrders, archivedYears)
 * to distinguish a populated database from an empty initial skeleton.
 */
export function countAppStateRecords(state?: Partial<AppState> | null): number {
  if (!state) return 0;
  return (
    (state.members?.length || 0) +
    (state.transactions?.length || 0) +
    (state.bookings?.length || 0) +
    (state.gadgetOrders?.length || 0) +
    (state.archivedYears?.length || 0) +
    (state.receipts?.length || 0) +
    (state.giftVouchers?.length || 0)
  );
}

export interface YearTransitionMemberStats {
  totalMembersRetained: number;
  expiredCardsToRenewCount: number;
  stillValidTessera365Count: number;
}

function isCardValidForNewYear(member: Member, targetNewYear: number): boolean {
  if (member.cardValidityType !== 'tessera_365') return false;
  const exp = (member.expiryDate || '').trim();
  if (!exp) return false;
  const yearMatch = exp.match(/(\d{4})/);
  if (!yearMatch) return false;
  const expYear = Number(yearMatch[1]);
  return Number.isFinite(expYear) && expYear >= targetNewYear;
}

export function computeYearTransitionMemberStats(
  members: Member[],
  _closingYear: number,
  targetNewYear: number
): YearTransitionMemberStats {
  let stillValidTessera365Count = 0;
  let expiredCardsToRenewCount = 0;

  for (const m of members) {
    if (isCardValidForNewYear(m, targetNewYear)) {
      stillValidTessera365Count++;
    } else {
      expiredCardsToRenewCount++;
    }
  }

  return {
    totalMembersRetained: members.length,
    expiredCardsToRenewCount,
    stillValidTessera365Count,
  };
}

export function archiveFiscalYearState(
  currentState: AppState,
  targetNewYear: number
): { nextState: AppState; archivedRecord: ArchivedFiscalYear } {
  const closingYear = currentState.profile.activeYear;
  const totals = calculateCashTotals(
    currentState.transactions,
    currentState.initialFund,
    currentState.initialFundBank,
    currentState.initialFundCash,
    {
      initialPaypal: currentState.profile.initialFundPaypal || 0,
      paymentAccounts: currentState.profile.paymentAccounts,
      paypalExpenseSourceAccount: currentState.profile.paypalExpenseSourceAccount,
      customPaymentAccounts: currentState.profile.customPaymentAccounts,
    }
  );

  const closingYearReceipts = Array.isArray(currentState.receipts)
    ? currentState.receipts
        .filter((r) => r && r.year === closingYear)
        .map((r) => ({ ...r }))
    : [];

  const archivedRecord: ArchivedFiscalYear = {
    id: newId(`arch-${closingYear}`),
    year: closingYear,
    archivedAt: todayIso(),
    summary: {
      initialFund: totals.initialFund,
      initialBankBalance: totals.initialBank,
      initialCashBalance: totals.initialCash,
      initialPaypalBalance: totals.initialPaypal,
      totalIncome: totals.totalIncome,
      totalExpense: totals.totalExpense,
      netBalance: totals.netBalance,
      finalTotalBalance: totals.currentTotal,
      finalBankBalance: totals.currentBank,
      finalCashBalance: totals.currentCash,
      finalPaypalBalance: totals.currentPaypal,
      customAccountBalances: totals.customAccountBalances.map((ca) => ({ ...ca })),
      membersCount: currentState.members.length,
      eventsCount: currentState.events.length,
      bookingsCount: currentState.bookings.length,
    },
    transactions: [...currentState.transactions],
    events: [...currentState.events],
    bookings: [...currentState.bookings],
    gadgetOrders: [...currentState.gadgetOrders],
    membersSnapshot: currentState.members.map((m) => ({ ...m })),
    receipts: closingYearReceipts,
    accountingGoogleSheetId: currentState.profile.accountingGoogleSheetId,
    accountingGoogleSheetUrl: currentState.profile.accountingGoogleSheetUrl,
  };

  // Transition members: retain all members in registry; archive solar cards into cardHistory while keeping valid Tessera 365
  const transitionedMembers: Member[] = currentState.members.map((m) => {
    const isValidInNewYear = isCardValidForNewYear(m, targetNewYear);

    const historyEntry: MemberCardRecord | null = m.membershipCardNumber
      ? {
          id: `card-${closingYear}-${m.id}`,
          cardNumber: m.membershipCardNumber,
          issueDate: m.cardIssueDate || `${closingYear}-01-01`,
          expiryDate: m.expiryDate || `${closingYear}-12-31`,
          validityType: m.cardValidityType || 'solare',
          insuranceType: m.insuranceType,
        }
      : null;

    const existingHistory = Array.isArray(m.cardHistory) ? [...m.cardHistory] : [];
    if (
      historyEntry &&
      !existingHistory.some((h) => h.cardNumber === historyEntry.cardNumber)
    ) {
      existingHistory.push(historyEntry);
    }

    if (isValidInNewYear) {
      return {
        ...m,
        cardHistory: existingHistory,
      };
    }

    return {
      ...m,
      isPaid: false,
      cardHistory: existingHistory,
    };
  });

  const nextCustomPaymentAccounts = Array.isArray(currentState.profile.customPaymentAccounts)
    ? currentState.profile.customPaymentAccounts.map((acc) => {
        const closingAcc = totals.customAccountBalances.find((cb) => cb.id === acc.id);
        return {
          ...acc,
          initialBalance: closingAcc ? closingAcc.currentBalance : acc.initialBalance,
        };
      })
    : currentState.profile.customPaymentAccounts;

  // Assemblea obbligatoria di approvazione del rendiconto dell'anno chiuso (entro il 30/04 dell'anno nuovo).
  // Si crea solo se non ne esiste già una per quell'anno: quella esistente non viene toccata.
  const currentAssemblies = Array.isArray(currentState.assemblies) ? currentState.assemblies : [];
  const hasApprovalAssembly = currentAssemblies.some(
    (a) => a && a.fiscalYear === closingYear && a.type === 'ordinaria_rendiconto'
  );
  const nextAssemblies: AssemblyMeeting[] = hasApprovalAssembly
    ? currentAssemblies
    : [
        {
          id: newId(`asm-${closingYear}-rendiconto`),
          fiscalYear: closingYear,
          title: approvalAssemblyTitle(closingYear),
          type: 'ordinaria_rendiconto',
          ...approvalAssemblyDates(closingYear),
          status: 'da_convocare',
          minutesSummary: `Approvazione del rendiconto economico-finanziario dell'esercizio chiuso al 31/12/${closingYear} (saldo riportato al ${targetNewYear}: € ${totals.currentTotal.toFixed(2)}).`,
        },
        ...currentAssemblies,
      ];

  const safeSchemaVersion =
    typeof currentState.schemaVersion === 'number' &&
    Number.isFinite(currentState.schemaVersion) &&
    currentState.schemaVersion > CURRENT_SCHEMA_VERSION
      ? Math.floor(currentState.schemaVersion)
      : CURRENT_SCHEMA_VERSION;

  const nextState: AppState = {
    ...currentState,
    schemaVersion: safeSchemaVersion,
    version: (currentState.version || 1) + 1,
    updatedAt: new Date().toISOString(),
    profile: {
      ...currentState.profile,
      activeYear: targetNewYear,
      initialFundPaypal: totals.currentPaypal,
      customPaymentAccounts: nextCustomPaymentAccounts,
      // L'anno nuovo avrà un suo Foglio Google: quello dell'anno chiuso resta nell'archivio
      // e non deve essere svuotato e riscritto dal primo "Aggiorna Foglio Google".
      accountingGoogleSheetId: undefined,
      accountingGoogleSheetUrl: undefined,
    },
    initialFund: totals.currentTotal,
    initialFundBank: totals.currentBank,
    initialFundCash: totals.currentCash,
    members: transitionedMembers,
    transactions: [],
    bookings: [],
    gadgetOrders: [],
    assemblies: nextAssemblies,
    archivedYears: [
      archivedRecord,
      ...currentState.archivedYears.filter((a) => a.year !== closingYear),
    ],
  };

  return { nextState, archivedRecord };
}

/**
 * Pure referential-integrity helper: deletes a member while preserving all historical accounting transactions,
 * bookings, gadget orders, and receipts (unlinking `memberId` to `undefined` and retaining `relatedMemberName`).
 */
export function deleteMemberFromState(state: AppState, memberId: string): AppState {
  const deletedMember = state.members.find((m) => m.id === memberId);
  return {
    ...state,
    members: state.members.filter((m) => m.id !== memberId),
    transactions: state.transactions.map((t) =>
      t.memberId === memberId
        ? {
            ...t,
            memberId: undefined,
            relatedMemberName: t.relatedMemberName || deletedMember?.childName,
          }
        : t
    ),
    bookings: state.bookings.map((b) =>
      b.memberId === memberId ? { ...b, memberId: undefined } : b
    ),
    gadgetOrders: state.gadgetOrders.map((o) =>
      o.memberId === memberId ? { ...o, memberId: undefined } : o
    ),
    receipts: (state.receipts || []).map((r) =>
      r.memberId === memberId ? { ...r, memberId: undefined } : r
    ),
    ...(state.giftVouchers ? { giftVouchers: unlinkVoucherMember(state.giftVouchers, memberId) } : {}),
  };
}

/** Pacchetto E-2: i buoni del socio eliminato restano con il nome scritto (beneficiario «in sospeso»). */
function unlinkVoucherMember(vouchers: GiftVoucher[], memberId: string): GiftVoucher[] {
  return vouchers.map((v) => {
    if (v.beneficiaryMemberId !== memberId && v.buyerMemberId !== memberId) return v;
    const next = { ...v };
    if (next.beneficiaryMemberId === memberId) delete next.beneficiaryMemberId;
    if (next.buyerMemberId === memberId) delete next.buyerMemberId;
    return next;
  });
}

/** Quello che serve per annullare l'eliminazione di un socio (redesign 2b-5b, "Annulla" per 5 secondi). */
export interface MemberRemoval {
  member: Member;
  /** Posizione del socio nell'elenco. */
  index: number;
  /** Movimenti, iscrizioni, ordini gadget e ricevute collegati al socio (`memberId`). */
  transactionIds: string[];
  bookingIds: string[];
  gadgetOrderIds: string[];
  receiptIds: string[];
  /** Movimenti senza `relatedMemberName`, che l'eliminazione riempie con il nome del socio. */
  filledNameIds: string[];
  /** Pacchetto E-2: buoni regalo di cui il socio è beneficiario o acquirente. */
  beneficiaryVoucherIds?: string[];
  buyerVoucherIds?: string[];
}

const idsLinkedTo = (items: { id: string; memberId?: string }[], memberId: string): string[] =>
  items.filter((x) => x.memberId === memberId).map((x) => x.id);

/** Fotografa un socio prima dell'eliminazione; `null` se non esiste. */
export function captureMemberRemoval(state: AppState, memberId: string): MemberRemoval | null {
  const index = state.members.findIndex((m) => m.id === memberId);
  if (index < 0) return null;
  return {
    member: state.members[index],
    index,
    transactionIds: idsLinkedTo(state.transactions, memberId),
    bookingIds: idsLinkedTo(state.bookings, memberId),
    gadgetOrderIds: idsLinkedTo(state.gadgetOrders, memberId),
    receiptIds: idsLinkedTo(state.receipts || [], memberId),
    filledNameIds: state.transactions
      .filter((t) => t.memberId === memberId && !t.relatedMemberName)
      .map((t) => t.id),
    beneficiaryVoucherIds: (state.giftVouchers ?? [])
      .filter((v) => v.beneficiaryMemberId === memberId)
      .map((v) => v.id),
    buyerVoucherIds: (state.giftVouchers ?? []).filter((v) => v.buyerMemberId === memberId).map((v) => v.id),
  };
}

/**
 * Annulla l'eliminazione: rimette il socio al suo posto (al massimo in fondo) e ricollega solo ciò che è
 * ancora presente e non è stato collegato ad altro nel frattempo. Il nome messo sui movimenti
 * dall'eliminazione si toglie solo se è ancora quello. Se il socio c'è già restituisce lo stato invariato.
 */
export function restoreMemberRemoval(state: AppState, removal: MemberRemoval): AppState {
  const { member } = removal;
  if (state.members.some((m) => m.id === member.id)) return state;
  const members = [...state.members];
  members.splice(Math.min(removal.index, members.length), 0, member);
  const relink = <T extends { id: string; memberId?: string }>(items: T[], ids: string[]): T[] => {
    const wanted = new Set(ids);
    return items.map((x) => (wanted.has(x.id) && !x.memberId ? { ...x, memberId: member.id } : x));
  };
  const filled = new Set(removal.filledNameIds);
  const transactions = relink(state.transactions, removal.transactionIds).map((t) => {
    if (!filled.has(t.id) || t.memberId !== member.id || t.relatedMemberName !== member.childName) return t;
    const { relatedMemberName: _filled, ...rest } = t;
    return rest as CashTransaction;
  });
  return {
    ...state,
    members,
    transactions,
    bookings: relink(state.bookings, removal.bookingIds),
    gadgetOrders: relink(state.gadgetOrders, removal.gadgetOrderIds),
    receipts: relink(state.receipts || [], removal.receiptIds),
    ...(state.giftVouchers ? { giftVouchers: relinkVouchers(state.giftVouchers, removal) } : {}),
  };
}

function relinkVouchers(vouchers: GiftVoucher[], removal: MemberRemoval): GiftVoucher[] {
  const asBeneficiary = new Set(removal.beneficiaryVoucherIds ?? []);
  const asBuyer = new Set(removal.buyerVoucherIds ?? []);
  return vouchers.map((v) => {
    const beneficiary = asBeneficiary.has(v.id) && !v.beneficiaryMemberId;
    const buyer = asBuyer.has(v.id) && !v.buyerMemberId;
    if (!beneficiary && !buyer) return v;
    return {
      ...v,
      ...(beneficiary ? { beneficiaryMemberId: removal.member.id } : {}),
      ...(buyer ? { buyerMemberId: removal.member.id } : {}),
    };
  });
}

/**
 * Pure referential-integrity helper: deletes an event and its bookings while preserving all accounting
 * transactions and receipts (unlinking `relatedEventId` and `bookingId` to `undefined`).
 */
export function deleteEventFromState(state: AppState, eventId: string): AppState {
  const removedBookingIds = new Set(
    state.bookings.filter((b) => b.eventId === eventId).map((b) => b.id)
  );
  return {
    ...state,
    events: state.events.filter((e) => e.id !== eventId),
    bookings: state.bookings.filter((b) => b.eventId !== eventId),
    transactions: state.transactions.map((t) => {
      const clearEvent = t.relatedEventId === eventId;
      const clearBooking = Boolean(t.bookingId && removedBookingIds.has(t.bookingId));
      if (!clearEvent && !clearBooking) return t;
      return {
        ...t,
        ...(clearEvent ? { relatedEventId: undefined } : {}),
        ...(clearBooking ? { bookingId: undefined } : {}),
      };
    }),
    receipts: (state.receipts || []).map((r) =>
      r.bookingId && removedBookingIds.has(r.bookingId)
        ? { ...r, bookingId: undefined }
        : r
    ),
  };
}

/**
 * Pure referential-integrity helper: deletes an event booking, either deleting or unlinking its linked
 * transactions, and unlinking `bookingId` (plus any deleted `transactionId`) on emitted receipts.
 */
export function deleteBookingFromState(
  state: AppState,
  bookingId: string,
  alsoDeleteLinkedTransactions = false
): AppState {
  const deletedTxIds = alsoDeleteLinkedTransactions
    ? new Set(state.transactions.filter((t) => t.bookingId === bookingId).map((t) => t.id))
    : new Set<string>();

  const released = releaseVoucherUses(state.giftVouchers ?? [], { bookingId });
  return {
    ...state,
    ...(released.removed.length ? { giftVouchers: released.vouchers } : {}),
    bookings: state.bookings.filter((b) => b.id !== bookingId),
    transactions: alsoDeleteLinkedTransactions
      ? state.transactions.filter((t) => t.bookingId !== bookingId)
      : state.transactions.map((t) =>
          t.bookingId === bookingId ? { ...t, bookingId: undefined } : t
        ),
    receipts: (state.receipts || []).map((r) => {
      const clearBooking = r.bookingId === bookingId;
      const clearTx = Boolean(r.transactionId && deletedTxIds.has(r.transactionId));
      if (!clearBooking && !clearTx) return r;
      return {
        ...r,
        ...(clearBooking ? { bookingId: undefined } : {}),
        ...(clearTx ? { transactionId: undefined } : {}),
      };
    }),
  };
}

/** Quello che serve per annullare il ritiro di un'iscrizione (redesign 2b-1b, "Annulla" per 5 secondi). */
export interface BookingRemoval {
  booking: EventBooking;
  /** Posizione dell'iscrizione nell'elenco. */
  index: number;
  /** Movimenti collegati all'iscrizione (`bookingId`), com'erano. */
  transactions: CashTransaction[];
  /** Posizione di ciascuno di quei movimenti nell'elenco, nello stesso ordine. */
  transactionIndexes: number[];
  /** Ricevute che puntano all'iscrizione o a quei movimenti, com'erano. */
  receipts: IssuedReceipt[];
  /** Pacchetto E-2: usi dei buoni regalo collegati all'iscrizione, com'erano. */
  voucherUses?: RemovedVoucherUse[];
}

/** Copia da `original` i campi di collegamento indicati, compresa la loro assenza. */
function withLinksOf<T extends object>(current: T, original: T, keys: (keyof T)[]): T {
  const next = { ...current };
  for (const key of keys) {
    if (key in original) next[key] = original[key];
    else delete next[key];
  }
  return next;
}

/** Fotografa un'iscrizione prima del ritiro; `null` se non esiste. */
export function captureBookingRemoval(state: AppState, bookingId: string): BookingRemoval | null {
  const index = state.bookings.findIndex((b) => b.id === bookingId);
  if (index < 0) return null;
  const transactions: CashTransaction[] = [];
  const transactionIndexes: number[] = [];
  state.transactions.forEach((t, i) => {
    if (t.bookingId === bookingId) {
      transactions.push(t);
      transactionIndexes.push(i);
    }
  });
  const txIds = new Set(transactions.map((t) => t.id));
  const receipts = (state.receipts || []).filter(
    (r) => r.bookingId === bookingId || Boolean(r.transactionId && txIds.has(r.transactionId))
  );
  const voucherUses = releaseVoucherUses(state.giftVouchers ?? [], { bookingId }).removed;
  return {
    booking: state.bookings[index],
    index,
    transactions,
    transactionIndexes,
    receipts,
    ...(voucherUses.length ? { voucherUses } : {}),
  };
}

/**
 * Annulla il ritiro: rimette l'iscrizione al suo posto (al massimo in fondo), reinserisce i movimenti
 * eliminati alla loro posizione e ricollega quelli tenuti, ricollega le ricevute. Tocca solo i collegamenti
 * (`bookingId`, `transactionId`) di movimenti e ricevute ancora presenti, così le altre modifiche restano.
 * Se l'iscrizione c'è già restituisce lo stato invariato.
 */
export function restoreBookingRemoval(state: AppState, removal: BookingRemoval): AppState {
  if (state.bookings.some((b) => b.id === removal.booking.id)) return state;
  const bookings = [...state.bookings];
  bookings.splice(Math.min(removal.index, bookings.length), 0, removal.booking);

  const transactions = [...state.transactions];
  removal.transactions.forEach((original, k) => {
    const at = transactions.findIndex((t) => t.id === original.id);
    if (at >= 0) {
      transactions[at] = withLinksOf(transactions[at], original, ['bookingId']);
    } else {
      transactions.splice(Math.min(removal.transactionIndexes[k], transactions.length), 0, original);
    }
  });

  const byId = new Map(removal.receipts.map((r) => [r.id, r]));
  const receipts = (state.receipts || []).map((r) => {
    const original = byId.get(r.id);
    return original ? withLinksOf(r, original, ['bookingId', 'transactionId']) : r;
  });

  const voucherUses = removal.voucherUses ?? [];
  return {
    ...state,
    bookings,
    transactions,
    receipts,
    ...(voucherUses.length ? { giftVouchers: restoreVoucherUses(state.giftVouchers ?? [], voucherUses) } : {}),
  };
}

/** Ciò che serve per annullare l'eliminazione di un movimento (costo o compenso di un evento). */
export interface TransactionRemoval {
  transaction: CashTransaction;
  index: number;
  /** Ricevute collegate al movimento al momento dell'eliminazione. */
  receiptIds: string[];
}

export function captureTransactionRemoval(state: AppState, id: string): TransactionRemoval | null {
  const index = state.transactions.findIndex((t) => t.id === id);
  if (index < 0) return null;
  return {
    transaction: state.transactions[index],
    index,
    receiptIds: (state.receipts || []).filter((r) => r.transactionId === id).map((r) => r.id),
  };
}

/**
 * Rimette il movimento alla sua posizione e ricollega le sue ricevute, se nel frattempo non sono state
 * collegate a un altro movimento. Le altre modifiche restano; se il movimento c'è già, non cambia nulla.
 */
export function restoreTransactionRemoval(state: AppState, removal: TransactionRemoval): AppState {
  const id = removal.transaction.id;
  if (state.transactions.some((t) => t.id === id)) return state;
  const transactions = [...state.transactions];
  transactions.splice(Math.min(removal.index, transactions.length), 0, removal.transaction);
  const ids = new Set(removal.receiptIds);
  return {
    ...state,
    transactions,
    receipts: (state.receipts || []).map((r) =>
      ids.has(r.id) && !r.transactionId ? { ...r, transactionId: id } : r
    ),
  };
}

/** Redesign 2b-2c: l'istantanea di più movimenti prima di eliminarli, nell'ordine in cui stanno. */
export function captureTransactionRemovals(state: AppState, ids: string[]): TransactionRemoval[] {
  const wanted = new Set(ids);
  return state.transactions.flatMap((tx) => {
    if (!wanted.has(tx.id)) return [];
    const removal = captureTransactionRemoval(state, tx.id);
    return removal ? [removal] : [];
  });
}

/** Rimette i movimenti eliminati insieme, ciascuno al suo posto, con le stesse regole di `restoreTransactionRemoval`. */
export function restoreTransactionRemovals(state: AppState, removals: TransactionRemoval[]): AppState {
  return [...removals].sort((a, b) => a.index - b.index).reduce(restoreTransactionRemoval, state);
}

/** Redesign 2b-2d: ciò che serve per annullare l'eliminazione di un piano ricorrente (ed eventualmente delle sue rate). */
export interface RecurringRemoval {
  plan: RecurringExpensePlan;
  index: number;
  transactions: TransactionRemoval[];
}

export function captureRecurringRemoval(
  state: AppState,
  planId: string,
  transactionIds: string[] = [],
): RecurringRemoval | null {
  const plans = state.recurringExpenses || [];
  const index = plans.findIndex((p) => p.id === planId);
  if (index < 0) return null;
  return { plan: plans[index], index, transactions: captureTransactionRemovals(state, transactionIds) };
}

/** Toglie il piano e, se indicati, i movimenti (scollegando le ricevute come `deleteTransactionsFromState`). */
export function removeRecurringFromState(state: AppState, planId: string, transactionIds: string[] = []): AppState {
  return {
    ...deleteTransactionsFromState(state, transactionIds),
    recurringExpenses: (state.recurringExpenses || []).filter((p) => p.id !== planId),
  };
}

/** Rimette il piano al suo posto e i movimenti tolti con lui; se il piano c'è già, non lo duplica. */
export function restoreRecurringRemoval(state: AppState, removal: RecurringRemoval): AppState {
  const plans = [...(state.recurringExpenses || [])];
  if (!plans.some((p) => p.id === removal.plan.id)) {
    plans.splice(Math.min(removal.index, plans.length), 0, removal.plan);
  }
  return { ...restoreTransactionRemovals(state, removal.transactions), recurringExpenses: plans };
}

/**
 * Pure referential-integrity helper: deletes a gadget order while preserving accounting transactions
 * and receipts (unlinking `gadgetOrderId` to `undefined`).
 */
export function deleteGadgetOrderFromState(state: AppState, orderId: string): AppState {
  return {
    ...state,
    gadgetOrders: state.gadgetOrders.filter((o) => o.id !== orderId),
    transactions: state.transactions.map((t) =>
      t.gadgetOrderId === orderId ? { ...t, gadgetOrderId: undefined } : t
    ),
    receipts: (state.receipts || []).map((r) =>
      r.gadgetOrderId === orderId ? { ...r, gadgetOrderId: undefined } : r
    ),
  };
}

/**
 * Pure referential-integrity helper: deletes one or more transactions and unlinks `transactionId`
 * on any emitted receipts that referenced them.
 */
export function deleteTransactionsFromState(
  state: AppState,
  transactionIds: string[]
): AppState {
  if (!transactionIds || transactionIds.length === 0) return state;
  const idSet = new Set(transactionIds);
  return {
    ...state,
    transactions: state.transactions.filter((t) => !idSet.has(t.id)),
    receipts: (state.receipts || []).map((r) =>
      r.transactionId && idSet.has(r.transactionId)
        ? { ...r, transactionId: undefined }
        : r
    ),
  };
}

/**
 * Pure referential-integrity helper: deletes a staff collaborator while preserving all historical
 * accounting transactions (unlinking `staffId` to `undefined` and retaining `relatedMemberName`).
 */
export function deleteStaffMemberFromState(state: AppState, staffId: string): AppState {
  const deletedStaff = state.staff.find((s) => s.id === staffId);
  return {
    ...state,
    staff: state.staff.filter((s) => s.id !== staffId),
    transactions: state.transactions.map((t) =>
      t.staffId === staffId
        ? {
            ...t,
            staffId: undefined,
            relatedMemberName: t.relatedMemberName || deletedStaff?.name,
          }
        : t
    ),
  };
}

/**
 * Compact JSON serialization without indentation for fast internal autosave (IndexedDB / Drive SaveQueue).
 */
export function serializeAppStateCompact(state: AppState): string {
  return JSON.stringify(state);
}

/**
 * Pretty-printed JSON serialization with 2-space indentation for user-downloaded .json files.
 */
export function exportBackupJSON(state: AppState): string {
  return JSON.stringify(state, null, 2);
}

export function parseBackupJSON(jsonString: string): AppState | null {
  try {
    if (!jsonString || !jsonString.trim()) return null;
    const parsed = JSON.parse(jsonString);
    if (!parsed || typeof parsed !== 'object') return null;
    if (!parsed.profile && !Array.isArray(parsed.transactions) && !Array.isArray(parsed.members)) {
      return null;
    }
    return migrateState(parsed, parsed.profile?.activeYear || currentYear());
  } catch {
    return null;
  }
}

export function downloadJsonBackup(data: AppState, customFileName?: string): void {
  const json = exportBackupJSON(data);
  const blob = new Blob([json], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const dateStr = todayIso();
  a.href = url;
  a.download = customFileName || `backup_apuacamp_${dateStr}.json`;
  a.click();
  URL.revokeObjectURL(url);
}
