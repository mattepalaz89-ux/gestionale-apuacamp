import React, { useState, useMemo, useEffect, useRef } from 'react';
import {
  CashTransaction,
  Member,
  StaffMember,
  AssociationProfile,
  DuplicateTransactionGroup,
  RecurringExpensePlan,
  ArchivedFiscalYear,
  EventItem,
} from '../types';
import { calculateCashTotals } from '../utils/finance';
import { todayIso } from '../utils/dates';
import { newId } from '../utils/ids';
import { CashHeader, type ImportMode } from '../cash/CashHeader';
import { TransactionPanel } from '../cash/TransactionPanel';
import type { StaffPaymentRequest } from '../staff/staffPage';
import {
  newTransactionForm,
  savedMessage,
  transactionFormFrom,
  transactionFromForm,
  transactionUpdatedFromForm,
  type LastChoice,
  type TransactionFormValues,
  type TransactionKind,
} from '../cash/transactionForm';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { useToast } from '../ui/Toast';
import { formatCurrency, t, tPlural } from '../i18n';
import {
  exportTransactionsToCSV,
  exportAccountingToExcel,
  buildAccountingSpreadsheetTabs,
} from '../utils/export';
import {
  downloadEmptyExcelTemplate,
  readUploadedSpreadsheetRows,
  parseTransactionsFromRows,
} from '../utils/csvExcelImporter';
import {
  syncAccountingGoogleSheet,
  uploadFileToDrive,
} from '../services/googleWorkspace';
import {
  accountsWithMovements,
  fundFormFrom,
  fundsFromForm,
  previousYearClosing,
  type FundFormValues,
  type FundValues,
} from '../cash/fundForm';
import { CashNotices, type CashStatusMessage } from '../cash/CashNotices';
import { CashSummary } from '../cash/CashSummary';
import { FundPanel } from '../cash/FundPanel';
import type { RecurringRemoval, TransactionRemoval } from '../utils/storage';
import { NO_FILTERS, filterLedger, type LedgerFilters, type LedgerSort } from '../cash/ledger';
import { LedgerSection, type LedgerRowHandlers } from '../cash/LedgerSection';
import { DESKTOP_QUERY, useMediaQuery } from '../navigation/useMediaQuery';
import { evaluateRecurringExpensePlans, buildTransactionFromOccurrence, type RecurringExpenseOccurrence } from '../utils/recurringExpenses';
import { RecurringSection } from '../cash/RecurringSection';
import { RecurringPanel } from '../cash/RecurringPanel';
import {
  newRecurringForm,
  recurringPlanFromForm,
  unpaidTransactions,
  type RecurringFormValues,
} from '../cash/recurringForm';

interface CashFlowViewProps {
  transactions: CashTransaction[];
  /** Archivi degli anni chiusi: servono per proporre i saldi finali dell'anno precedente. */
  archivedYears?: ArchivedFiscalYear[];
  members: Member[];
  staff?: StaffMember[];
  events?: EventItem[];
  profile: AssociationProfile;
  googleUserEmail: string | null;
  initialFund: number;
  initialFundBank: number;
  initialFundCash: number;
  duplicateGroups?: DuplicateTransactionGroup[];
  onOpenDuplicatesModal?: () => void;
  recurringExpenses?: RecurringExpensePlan[];
  /** Redesign 2b-2d: il piano e le rate create, per "Annulla"; null se l'app rifiuta la modifica. */
  onAddRecurringExpense?: (
    plan: Omit<RecurringExpensePlan, 'id'>,
    autoGenerateCurrentYearTransactions: boolean
  ) => { plan: RecurringExpensePlan; transactions: CashTransaction[] } | null;
  /** Con `transactionIds` toglie anche quei movimenti (Annulla di un piano appena creato). */
  onDeleteRecurringExpense?: (id: string, transactionIds?: string[]) => RecurringRemoval | null;
  onRestoreRecurringExpense?: (removal: RecurringRemoval) => boolean;
  onRegisterRecurringOccurrences?: (newTransactions: Omit<CashTransaction, 'id'>[]) => CashTransaction[] | null;
  /** Restituisce il movimento creato, oppure niente se l'app ha rifiutato la modifica. */
  onAddTransaction: (tx: Omit<CashTransaction, 'id'>) => CashTransaction | void;
  /** `false` se l'app rifiuta la modifica. */
  onUpdateTransaction?: (tx: CashTransaction) => boolean;
  /** Pacchetto E-3: i compensi dei collaboratori si registrano e si modificano nella scheda unica «Compenso». */
  onOpenStaffPayment?: (request: StaffPaymentRequest) => void;
  /** Ciò che serve ad Annulla, o `null` se non è stato eliminato niente (redesign 2b-2c). */
  onDeleteTransaction: (id: string) => TransactionRemoval[] | null;
  onDeleteMultipleTransactions?: (ids: string[]) => TransactionRemoval[] | null;
  onRestoreTransactions?: (removals: TransactionRemoval[]) => boolean;
  onImportTransactions: (
    txs: CashTransaction[],
    mode: 'append' | 'replace',
    newFunds?: { initialFund: number; initialFundBank: number; initialFundCash: number }
  ) => void;
  /** Salva fondo, PayPal e conti in un passo; false se l'app rifiuta la modifica. */
  onSaveFunds: (funds: FundValues) => boolean;
  onUpdateProfile: (profile: AssociationProfile) => void;
  onOpenReceiptModalForTransaction: (tx: CashTransaction) => void;
  onNavigateToArchive?: () => void;
  onOpenReceiptsRegistry?: () => void;
  receiptsCount?: number;
  /** Richiesta della ricerca o di "+ Incasso": a ogni nuovo `seq` si apre il pannello del movimento. */
  newTransactionRequest?: { kind: TransactionKind; seq: number } | null;
  /** Richiesta di aprire "Fondo iniziale e conti" dalla ricerca (numero che cresce a ogni richiesta). */
  fundsRequest?: number | null;
  /** Richiesta di aprire "Nuova spesa ricorrente" dalla ricerca (numero che cresce a ogni richiesta). */
  recurringRequest?: number | null;
  /** Da Andamento: mostra solo le entrate o solo le uscite (pacchetto E-1). */
  ledgerTypeRequest?: { type: 'INCOME' | 'EXPENSE'; seq: number } | null;
}

export const CashFlowView: React.FC<CashFlowViewProps> = ({
  transactions,
  archivedYears = [],
  members,
  staff = [],
  events = [],
  profile,
  googleUserEmail,
  initialFund,
  initialFundBank,
  initialFundCash,
  duplicateGroups = [],
  onOpenDuplicatesModal,
  recurringExpenses = [],
  onAddRecurringExpense,
  onDeleteRecurringExpense,
  onRegisterRecurringOccurrences,
  onAddTransaction,
  onUpdateTransaction,
  onOpenStaffPayment,
  onDeleteTransaction,
  onDeleteMultipleTransactions,
  onRestoreTransactions,
  onImportTransactions,
  onSaveFunds,
  onUpdateProfile,
  onOpenReceiptModalForTransaction,
  onNavigateToArchive,
  onOpenReceiptsRegistry,
  receiptsCount = 0,
  newTransactionRequest = null,
  fundsRequest = null,
  onRestoreRecurringExpense,
  recurringRequest = null,
  ledgerTypeRequest = null,
}) => {
  // Movimenti (redesign 2b-2c): filtri, ordinamento e modifica nello stesso pannello di "Registra incasso".
  const [filters, setFilters] = useState<LedgerFilters>(NO_FILTERS);
  const [sort, setSort] = useState<LedgerSort>({ field: 'date', dir: 'desc' });
  const isDesktop = useMediaQuery(DESKTOP_QUERY);
  const [bannerMsg, setBannerMsg] = useState<CashStatusMessage | null>(null);
  const [isSyncingGoogle, setIsSyncingGoogle] = useState(false);

  // Multi-select state for bulk deletion
  const [selectedTxIds, setSelectedTxIds] = useState<Set<string>>(new Set());

  const [editTx, setEditTx] = useState<{
    seq: number;
    tx: CashTransaction;
    initial: TransactionFormValues;
    detailsOpen: boolean;
  } | null>(null);
  const editTxSeq = useRef(0);
  // "Carica giustificativo su Drive" dal menu della riga: un solo campo file, per il movimento scelto.
  const invoiceInput = useRef<HTMLInputElement>(null);
  const invoiceTarget = useRef<CashTransaction | null>(null);

  // Movimenti che fanno parte di un gruppo di possibili doppi.
  const duplicateIds = useMemo(() => {
    const ids = new Set<string>();
    for (const grp of duplicateGroups) {
      ids.add(grp.originalTransaction.id);
      for (const dup of grp.duplicateTransactions) ids.add(dup.id);
    }
    return ids;
  }, [duplicateGroups]);

  const totalExtraDuplicatesCount = useMemo(
    () => duplicateGroups.reduce((acc, g) => acc + g.duplicateTransactions.length, 0),
    [duplicateGroups]
  );

  // Pannello "Fondo iniziale e conti" (redesign 2b-2b): `seq` lo fa ripartire da capo a ogni apertura.
  const [fundPanel, setFundPanel] = useState<{ seq: number; initial: FundFormValues } | null>(null);
  const fundPanelSeq = useRef(0);
  const accountsInUse = useMemo(() => accountsWithMovements(transactions), [transactions]);

  // Modal State for adding transaction
  // Pannello "Registra incasso / spesa" (redesign 2b-2a): `seq` lo fa ripartire da capo a ogni apertura.
  const toast = useToast();
  const [newTx, setNewTx] = useState<{ seq: number; initial: TransactionFormValues } | null>(null);
  const newTxSeq = useRef(0);
  const lastChoice = useRef<LastChoice | undefined>(undefined);
  const [isZeroConfirmOpen, setIsZeroConfirmOpen] = useState(false);
  // Il messaggio di conferma agisce dopo il salvataggio: usa le funzioni più recenti.
  const latest = useRef({
    onDeleteTransaction,
    onDeleteMultipleTransactions,
    onOpenReceiptModalForTransaction,
    onSaveFunds,
    onUpdateTransaction,
    onRestoreTransactions,
    onDeleteRecurringExpense,
    onRestoreRecurringExpense,
  });
  latest.current = {
    onDeleteTransaction,
    onDeleteMultipleTransactions,
    onOpenReceiptModalForTransaction,
    onSaveFunds,
    onUpdateTransaction,
    onRestoreTransactions,
    onDeleteRecurringExpense,
    onRestoreRecurringExpense,
  };

  const openNewTransaction = (kind: TransactionKind) => {
    newTxSeq.current += 1;
    setNewTx({ seq: newTxSeq.current, initial: newTransactionForm(kind, todayIso(), lastChoice.current) });
  };

  useEffect(() => {
    if (newTransactionRequest && newTransactionRequest.seq > 0) openNewTransaction(newTransactionRequest.kind);
    // Solo quando arriva una nuova richiesta.
  }, [newTransactionRequest?.seq]);

  useEffect(() => {
    if (ledgerTypeRequest && ledgerTypeRequest.seq > 0) setFilters({ ...NO_FILTERS, type: ledgerTypeRequest.type });
    // Solo quando arriva una nuova richiesta.
  }, [ledgerTypeRequest?.seq]);

  useEffect(() => {
    if (fundsRequest && fundsRequest > 0) openFundPanel();
    // Solo quando arriva una nuova richiesta (ricerca "fondo iniziale").
  }, [fundsRequest]);

  // Spese ricorrenti (redesign 2b-2d): `seq` fa ripartire il pannello da capo a ogni apertura.
  const [recurringPanel, setRecurringPanel] = useState<{ seq: number; initial: RecurringFormValues } | null>(null);
  const recurringPanelSeq = useRef(0);
  const evaluatedPlans = useMemo(
    () => evaluateRecurringExpensePlans(recurringExpenses, transactions, profile.activeYear),
    [recurringExpenses, transactions, profile.activeYear],
  );
  const openRecurringPanel = () => {
    recurringPanelSeq.current += 1;
    setRecurringPanel({ seq: recurringPanelSeq.current, initial: newRecurringForm(profile.activeYear) });
  };

  useEffect(() => {
    if (recurringRequest && recurringRequest > 0) openRecurringPanel();
    // Solo quando arriva una nuova richiesta (ricerca "spesa ricorrente").
  }, [recurringRequest]);

  /** Annulla toglie proprio i movimenti appena creati. */
  const removeCreated = (ids: string[]) => {
    if (latest.current.onDeleteMultipleTransactions) latest.current.onDeleteMultipleTransactions(ids);
    else ids.forEach((id) => latest.current.onDeleteTransaction(id));
  };

  const handleSaveRecurring = (v: RecurringFormValues) => {
    if (!onAddRecurringExpense) return;
    const saved = onAddRecurringExpense(recurringPlanFromForm(v), v.registerNow);
    // Modifica rifiutata (Drive non caricato, sola lettura): il pannello resta aperto con i dati scritti.
    if (!saved) return;
    setRecurringPanel(null);
    const count = saved.transactions.length;
    toast.show({
      message: count > 0 ? tPlural('cash.recurring.savedWith', count) : t('cash.recurring.saved'),
      undo: () =>
        latest.current.onDeleteRecurringExpense?.(
          saved.plan.id,
          saved.transactions.map((tx) => tx.id),
        ),
    });
  };

  const registerRecurring = (payloads: Omit<CashTransaction, 'id'>[]) => {
    if (!onRegisterRecurringOccurrences || payloads.length === 0) return;
    const created = onRegisterRecurringOccurrences(payloads);
    if (!created || created.length === 0) return;
    toast.show({
      message: tPlural('cash.recurring.registered', created.length),
      undo: () => removeCreated(created.map((tx) => tx.id)),
    });
  };

  const handleRegisterOccurrences = (plan: RecurringExpensePlan, occurrences: RecurringExpenseOccurrence[]) =>
    registerRecurring(occurrences.map((occ) => buildTransactionFromOccurrence(plan, occ)));

  const handleDeleteRecurring = (plan: RecurringExpensePlan) => {
    const removal = onDeleteRecurringExpense?.(plan.id);
    if (!removal) return;
    toast.show({
      message: t('cash.recurring.deleted'),
      undo: latest.current.onRestoreRecurringExpense
        ? () => latest.current.onRestoreRecurringExpense?.(removal)
        : undefined,
    });
  };

  const totals = calculateCashTotals(
    transactions,
    initialFund,
    initialFundBank,
    initialFundCash,
    {
      initialPaypal: profile.initialFundPaypal || 0,
      paymentAccounts: profile.paymentAccounts,
      paypalExpenseSourceAccount: profile.paypalExpenseSourceAccount,
      customPaymentAccounts: profile.customPaymentAccounts,
    }
  );

  const filteredTransactions = useMemo(
    () => filterLedger(transactions, filters, sort.field, sort.dir),
    [transactions, filters, sort],
  );

  // Keep only valid existing IDs in selectedTxIds
  const activeSelectedIds = useMemo(() => {
    const existingSet = new Set(transactions.map((t) => t.id));
    const valid: string[] = [];
    selectedTxIds.forEach((id) => {
      if (existingSet.has(id)) valid.push(id);
    });
    return valid;
  }, [selectedTxIds, transactions]);

  const allFilteredSelected =
    filteredTransactions.length > 0 &&
    filteredTransactions.every((t) => selectedTxIds.has(t.id));

  const handleToggleSelectRow = (id: string) => {
    setSelectedTxIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  const handleToggleSelectAllFiltered = () => {
    if (allFilteredSelected) {
      setSelectedTxIds((prev) => {
        const next = new Set(prev);
        filteredTransactions.forEach((t) => next.delete(t.id));
        return next;
      });
    } else {
      setSelectedTxIds((prev) => {
        const next = new Set(prev);
        filteredTransactions.forEach((t) => next.add(t.id));
        return next;
      });
    }
  };

  const forgetSelected = (ids: string[]) =>
    setSelectedTxIds((prev) => {
      const next = new Set(prev);
      ids.forEach((id) => next.delete(id));
      return next;
    });

  /** Elimina senza "Sei sicuro?": il messaggio offre Annulla (redesign 2b-2c, scelta 21). */
  const showDeleted = (removals: TransactionRemoval[]) => {
    toast.show({
      message: tPlural('cash.ledger.deleted', removals.length, { count: String(removals.length) }),
      undo: latest.current.onRestoreTransactions
        ? () => latest.current.onRestoreTransactions?.(removals)
        : undefined,
    });
  };

  const handleDeleteOne = (tx: CashTransaction) => {
    const removals = onDeleteTransaction(tx.id);
    if (!removals) return;
    forgetSelected([tx.id]);
    showDeleted(removals);
  };

  const handleBulkDeleteSelected = () => {
    const ids = activeSelectedIds;
    if (ids.length === 0) return;
    const removals = onDeleteMultipleTransactions
      ? onDeleteMultipleTransactions(ids)
      : ids.flatMap((id) => onDeleteTransaction(id) ?? []);
    if (!removals || removals.length === 0) return;
    setSelectedTxIds(new Set());
    showDeleted(removals);
  };

  const openEditTransaction = (tx: CashTransaction, detailsOpen = false) => {
    // Un compenso di un collaboratore si modifica nella scheda «Compenso» (tipo, soglie, dettagli).
    if (tx.category === 'Staff' && tx.staffId && onOpenStaffPayment) {
      onOpenStaffPayment({ mode: 'edit', txId: tx.id });
      return;
    }
    editTxSeq.current += 1;
    setEditTx({ seq: editTxSeq.current, tx, initial: transactionFormFrom(tx, profile), detailsOpen });
  };

  const handleSaveEditedTransaction = (v: TransactionFormValues) => {
    if (!editTx || !onUpdateTransaction) return;
    const previous = editTx.tx;
    // Modifica rifiutata (Drive non caricato, sola lettura): il pannello resta aperto con i dati scritti.
    if (!onUpdateTransaction(transactionUpdatedFromForm(previous, v, members, profile))) return;
    setEditTx(null);
    toast.show({ message: t('cash.ledger.updated'), undo: () => latest.current.onUpdateTransaction?.(previous) });
  };

  const rowHandlers: LedgerRowHandlers = {
    onEdit: (tx) => openEditTransaction(tx),
    onAssociateEvent: (tx) => openEditTransaction(tx, true),
    onReceipt: (tx) => onOpenReceiptModalForTransaction(tx),
    onUploadInvoice: (tx) => {
      invoiceTarget.current = tx;
      invoiceInput.current?.click();
    },
    onDelete: handleDeleteOne,
  };

  const handleSaveNewTransaction = (v: TransactionFormValues) => {
    const saved = onAddTransaction(transactionFromForm(v, members, profile));
    // Modifica rifiutata (Drive non caricato, sola lettura): il pannello resta aperto con i dati scritti.
    if (!saved) return;
    lastChoice.current = { category: v.category, method: v.method };
    setNewTx(null);
    const isIncome = v.type === 'income';
    toast.show({
      message: savedMessage(saved),
      undo: () => latest.current.onDeleteTransaction(saved.id),
      action: isIncome
        ? { label: t('cash.saved.receipt'), onSelect: () => latest.current.onOpenReceiptModalForTransaction(saved) }
        : undefined,
      durationMs: isIncome ? 10_000 : undefined,
    });
  };

  const openFundPanel = () => {
    fundPanelSeq.current += 1;
    setFundPanel({ seq: fundPanelSeq.current, initial: fundFormFrom(initialFundBank, initialFundCash, profile) });
  };

  const handleSaveFunds = (v: FundFormValues) => {
    const previous: FundValues = {
      initialFund,
      initialFundBank,
      initialFundCash,
      initialFundPaypal: profile.initialFundPaypal || 0,
      customPaymentAccounts: profile.customPaymentAccounts || [],
    };
    // Modifica rifiutata (Drive non caricato, sola lettura): il pannello resta aperto con i dati scritti.
    if (!onSaveFunds(fundsFromForm(v))) return;
    setFundPanel(null);
    toast.show({ message: t('cash.fund.saved'), undo: () => latest.current.onSaveFunds(previous) });
  };

  const handleUploadCashFile = async (e: React.ChangeEvent<HTMLInputElement>, excelImportMode: ImportMode) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const rows = await readUploadedSpreadsheetRows(file);
      const parsed = parseTransactionsFromRows(rows, profile.activeYear);
      if (parsed.length === 0) {
        setBannerMsg({ type: 'err', text: t('cash.status.importEmpty') });
      } else {
        onImportTransactions(parsed, excelImportMode);
        setSelectedTxIds(new Set());
        setBannerMsg({
          type: 'ok',
          text: t(excelImportMode === 'replace' ? 'cash.status.importReplaced' : 'cash.status.importAppended', {
            count: parsed.length,
            file: file.name,
          }),
        });
      }
    } catch (err: any) {
      setBannerMsg({ type: 'err', text: err?.message || t('cash.status.importError') });
    } finally {
      e.target.value = '';
    }
  };

  const handleExportAccountingExcel = () => {
    exportAccountingToExcel({
      transactions,
      initialFund,
      initialFundBank,
      initialFundCash,
      initialFundPaypal: profile.initialFundPaypal || 0,
      paymentAccounts: profile.paymentAccounts,
      paypalExpenseSourceAccount: profile.paypalExpenseSourceAccount,
      customPaymentAccounts: profile.customPaymentAccounts,
      fiscalYear: profile.activeYear,
      associationName: profile.name,
    });
    setBannerMsg({ type: 'ok', text: t('cash.status.excelDone', { year: profile.activeYear }) });
  };

  // Salva o aggiorna il foglio Google della contabilità in "Gestionale ASD / 02_Contabilita_e_Cassa".
  // Redesign 2b-2d: niente conferma del browser, la voce del menu è già la scelta e non toglie dati.
  const handleSyncAccountingGoogleSheet = async () => {
    if (!googleUserEmail) {
      setBannerMsg({ type: 'err', text: t('cash.status.sheetNeedsGoogle') });
      return;
    }

    setIsSyncingGoogle(true);
    setBannerMsg(null);
    try {
      const tabs = buildAccountingSpreadsheetTabs({
        transactions,
        initialFund,
        initialFundBank,
        initialFundCash,
        initialFundPaypal: profile.initialFundPaypal || 0,
        paymentAccounts: profile.paymentAccounts,
        paypalExpenseSourceAccount: profile.paypalExpenseSourceAccount,
        customPaymentAccounts: profile.customPaymentAccounts,
        fiscalYear: profile.activeYear,
        associationName: profile.name,
      });

      const res = await syncAccountingGoogleSheet({
        existingSpreadsheetId: profile.accountingGoogleSheetId,
        title: `Contabilita_Cassa_${profile.name.replace(/\s+/g, '_')}_${profile.activeYear}`,
        tabs,
      });

      onUpdateProfile({
        ...profile,
        accountingGoogleSheetId: res.spreadsheetId,
        accountingGoogleSheetUrl: res.spreadsheetUrl,
      });

      setBannerMsg({
        type: 'ok',
        text: t('cash.status.sheetDone', { year: profile.activeYear }),
        linkUrl: res.spreadsheetUrl,
        linkLabel: t('cash.status.sheetOpen'),
      });
    } catch (err: any) {
      setBannerMsg({ type: 'err', text: err?.message || t('cash.status.sheetError') });
    } finally {
      setIsSyncingGoogle(false);
    }
  };

  // Carica il giustificativo del movimento in "Gestionale ASD / 02_Contabilita_e_Cassa".
  // Redesign 2b-2d: niente conferma del browser, la scelta del file è già la decisione.
  const handleUploadInvoiceToDrive = async (
    e: React.ChangeEvent<HTMLInputElement>,
    tx: CashTransaction
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!googleUserEmail) {
      setBannerMsg({ type: 'err', text: t('cash.status.invoiceNeedsGoogle') });
      e.target.value = '';
      return;
    }

    setIsSyncingGoogle(true);
    try {
      const uploaded = await uploadFileToDrive({
        name: `Giustificativo_${tx.date}_${file.name}`,
        content: file,
        mimeType: file.type || 'application/octet-stream',
        category: 'contabilita_cassa',
      });

      if (onUpdateTransaction) {
        onUpdateTransaction({
          ...tx,
          invoiceArchivedUrl: uploaded.webViewLink || `https://drive.google.com/file/d/${uploaded.id}/view`,
        });
      }

      setBannerMsg({
        type: 'ok',
        text: t('cash.status.invoiceDone', { name: uploaded.name }),
        linkUrl: uploaded.webViewLink,
        linkLabel: t('cash.status.invoiceOpen'),
      });
    } catch (err: any) {
      setBannerMsg({ type: 'err', text: err?.message || t('cash.status.invoiceError') });
    } finally {
      setIsSyncingGoogle(false);
      e.target.value = '';
    }
  };

  // Dopo la conferma (ConfirmDialog di pericolo, redesign 2b-2a); resta annullabile dall'intestazione.
  const handleZeroCashFlow = () => {
    setIsZeroConfirmOpen(false);
    onImportTransactions([], 'replace', {
      initialFund: 0,
      initialFundBank: 0,
      initialFundCash: 0,
    });
    setBannerMsg({ type: 'ok', text: t('cash.status.zeroed', { year: profile.activeYear }) });
  };

  return (
    <div className="flex flex-col gap-6">
      <CashHeader
        profile={profile}
        duplicateCount={totalExtraDuplicatesCount}
        receiptsCount={receiptsCount}
        busy={isSyncingGoogle}
        canZero={transactions.length > 0 || initialFund > 0}
        onAddIncome={() => openNewTransaction('income')}
        onAddExpense={() => openNewTransaction('expense')}
        onOpenDuplicates={onOpenDuplicatesModal}
        onExportExcel={handleExportAccountingExcel}
        onExportCsv={() => exportTransactionsToCSV(filteredTransactions)}
        onImportFile={handleUploadCashFile}
        onDownloadTemplate={() => downloadEmptyExcelTemplate('cassa', profile.name, profile.activeYear)}
        onSyncSheet={handleSyncAccountingGoogleSheet}
        onOpenReceiptsRegistry={onOpenReceiptsRegistry}
        onArchiveYear={onNavigateToArchive}
        onEditFunds={openFundPanel}
        onZero={() => setIsZeroConfirmOpen(true)}
      />

      <CashNotices
        duplicateNames={duplicateGroups.map((g) => `${g.personName} (${formatCurrency(g.amount)})`)}
        duplicateCount={totalExtraDuplicatesCount}
        onOpenDuplicates={onOpenDuplicatesModal}
        status={bannerMsg}
        onDismissStatus={() => setBannerMsg(null)}
        realigned={
          profile.initialFundMismatchNotice
            ? {
                from: profile.initialFundMismatchNotice.oldInitialFund,
                to: profile.initialFundMismatchNotice.realignedInitialFund,
              }
            : null
        }
        onAcknowledgeRealigned={() => onUpdateProfile({ ...profile, initialFundMismatchNotice: undefined })}
      />

      <CashSummary totals={totals} onEditFunds={openFundPanel} />

      {onAddRecurringExpense && onDeleteRecurringExpense && onRegisterRecurringOccurrences && (
        <RecurringSection
          year={profile.activeYear}
          evaluated={evaluatedPlans}
          onAdd={openRecurringPanel}
          onRegister={handleRegisterOccurrences}
          onRegisterAll={() => registerRecurring(unpaidTransactions(evaluatedPlans))}
          onDelete={handleDeleteRecurring}
        />
      )}

      <LedgerSection
        year={profile.activeYear}
        total={transactions.length}
        rows={filteredTransactions}
        events={events}
        isDesktop={isDesktop}
        filters={filters}
        sort={sort}
        onFiltersChange={setFilters}
        onSortChange={setSort}
        selected={new Set(activeSelectedIds)}
        onToggleRow={handleToggleSelectRow}
        onToggleAllShown={handleToggleSelectAllFiltered}
        onClearSelection={() => setSelectedTxIds(new Set())}
        onDeleteSelected={handleBulkDeleteSelected}
        duplicateIds={duplicateIds}
        onOpenDuplicates={onOpenDuplicatesModal}
        handlers={rowHandlers}
        onAddIncome={() => openNewTransaction('income')}
      />
      <input
        ref={invoiceInput}
        type="file"
        tabIndex={-1}
        aria-hidden="true"
        className="hidden"
        onChange={(e) => {
          const tx = invoiceTarget.current;
          if (tx) void handleUploadInvoiceToDrive(e, tx);
        }}
      />

      <FundPanel
        key={`fund-${fundPanel?.seq ?? 0}`}
        open={fundPanel !== null}
        year={profile.activeYear}
        initial={fundPanel?.initial ?? fundFormFrom(initialFundBank, initialFundCash, profile)}
        closing={previousYearClosing(archivedYears, profile.activeYear)}
        accountsInUse={accountsInUse}
        newAccountId={() => newId('acc')}
        onSubmit={handleSaveFunds}
        onClose={() => setFundPanel(null)}
      />

      <TransactionPanel
        key={`new-${newTx?.seq ?? 0}`}
        open={newTx !== null}
        initial={newTx?.initial ?? newTransactionForm('income', todayIso())}
        today={todayIso()}
        profile={profile}
        members={members}
        staff={staff}
        events={events}
        onSubmit={handleSaveNewTransaction}
        onClose={() => setNewTx(null)}
        onOpenAsStaffPayment={
          onOpenStaffPayment
            ? (v) => {
                setNewTx(null);
                onOpenStaffPayment({
                  mode: 'new',
                  prefill: {
                    amount: v.amount,
                    date: v.date,
                    method: v.method,
                    eventId: v.relatedEventId,
                    notes: v.description,
                  },
                });
              }
            : undefined
        }
      />

      {onUpdateTransaction && (
        <TransactionPanel
          key={`edit-${editTx?.seq ?? 0}`}
          mode="edit"
          open={editTx !== null}
          initial={editTx?.initial ?? newTransactionForm('income', todayIso())}
          initialDetailsOpen={editTx?.detailsOpen}
          today={todayIso()}
          profile={profile}
          members={members}
          staff={staff}
          events={events}
          onSubmit={handleSaveEditedTransaction}
          onClose={() => setEditTx(null)}
        />
      )}

      <RecurringPanel
        key={`recurring-${recurringPanel?.seq ?? 0}`}
        open={recurringPanel !== null}
        year={profile.activeYear}
        initial={recurringPanel?.initial ?? newRecurringForm(profile.activeYear)}
        onSubmit={handleSaveRecurring}
        onClose={() => setRecurringPanel(null)}
      />

      <ConfirmDialog
        open={isZeroConfirmOpen}
        tone="danger"
        title={t('cash.zero.title', { year: profile.activeYear })}
        description={t('cash.zero.description', { year: profile.activeYear })}
        confirmLabel={t('cash.zero.confirm')}
        onConfirm={handleZeroCashFlow}
        onCancel={() => setIsZeroConfirmOpen(false)}
      />
    </div>
  );
};
