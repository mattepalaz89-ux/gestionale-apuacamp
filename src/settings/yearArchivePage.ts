// Impostazioni › Anno e archivio (redesign 2b-13c, IMP-04…09): regole pure della pagina.
import type { ArchivedFiscalYear } from '../types';
import type { MessageKey } from '../i18n';
import { type AppState, computeYearTransitionMemberStats } from '../utils/storage';
import { calculateCashTotals } from '../utils/finance';
import { formatIsoToDisplay } from '../utils/dates';

/** Anni dopo i quali anonimizzare i dati sanitari negli archivi; 0 = solo a mano (come prima). */
export const RETENTION_OPTIONS: readonly number[] = [0, 1, 2, 3, 5];

/** Fin dove si può saltare chiudendo l'anno (un'associazione può restare ferma qualche anno). */
const MAX_YEARS_AHEAD = 10;

/** Controlla il nuovo anno scritto nel pannello «Chiudi l'anno»: chiave dell'errore, oppure null. */
export function validateTargetYear(text: string, activeYear: number): MessageKey | null {
  const value = text.trim();
  if (!value) return 'settings.year.close.targetRequired';
  if (!/^\d{4}$/.test(value)) return 'settings.year.close.targetInvalid';
  const year = Number(value);
  if (year <= activeYear) return 'settings.year.close.targetTooLow';
  if (year > activeYear + MAX_YEARS_AHEAD) return 'settings.year.close.targetTooHigh';
  return null;
}

export interface YearClosingSummary {
  year: number;
  target: number;
  transactions: number;
  total: number;
  bank: number;
  cash: number;
  membersRetained: number;
  cardsExpiring: number;
  tessera365Valid: number;
}

/** Cosa succede chiudendo l'anno in corso e passando a `target` (stessi calcoli di prima). */
export function yearClosingSummary(state: AppState, target: number): YearClosingSummary {
  const totals = calculateCashTotals(
    state.transactions,
    state.initialFund,
    state.initialFundBank,
    state.initialFundCash,
    {
      initialPaypal: state.profile.initialFundPaypal || 0,
      paymentAccounts: state.profile.paymentAccounts,
      paypalExpenseSourceAccount: state.profile.paypalExpenseSourceAccount,
      customPaymentAccounts: state.profile.customPaymentAccounts,
    },
  );
  const members = computeYearTransitionMemberStats(state.members, state.profile.activeYear, target);
  return {
    year: state.profile.activeYear,
    target,
    transactions: state.transactions.length,
    total: totals.currentTotal,
    bank: totals.currentBank,
    cash: totals.currentCash,
    membersRetained: members.totalMembersRetained,
    cardsExpiring: members.expiredCardsToRenewCount,
    tessera365Valid: members.stillValidTessera365Count,
  };
}

export interface ArchiveRow {
  id: string;
  year: number;
  archivedAt: string;
  onDrive: boolean;
  light: boolean;
  finalBalance: number;
  income: number;
  expense: number;
  /** null per un archivio leggero: i movimenti sono solo nel file su Drive. */
  transactions: number | null;
  members: number;
  events: number;
  archive: ArchivedFiscalYear;
}

/** Righe degli anni archiviati, il più recente prima. */
export function archiveRows(archivedYears: readonly ArchivedFiscalYear[]): ArchiveRow[] {
  return [...archivedYears]
    .sort((a, b) => b.year - a.year)
    .map((a) => {
      const light = !!a.isLightSummaryOnly;
      return {
        id: a.id,
        year: a.year,
        archivedAt: formatIsoToDisplay(a.archivedAt),
        onDrive: !!a.driveFileId,
        light,
        finalBalance: a.summary.finalTotalBalance,
        income: a.summary.totalIncome,
        expense: a.summary.totalExpense,
        transactions: light ? null : a.transactions.length,
        members: light ? a.summary.membersCount : a.membersSnapshot.length,
        events: light ? a.summary.eventsCount : a.events.length,
        archive: a,
      };
    });
}

/** Archivio «leggero»: i dettagli restano solo nel file su Drive, nel database il riepilogo (come prima). */
export function lightenArchive(arch: ArchivedFiscalYear): ArchivedFiscalYear {
  return {
    ...arch,
    transactions: [],
    membersSnapshot: [],
    events: [],
    bookings: [],
    gadgetOrders: [],
    isLightSummaryOnly: true,
  };
}
