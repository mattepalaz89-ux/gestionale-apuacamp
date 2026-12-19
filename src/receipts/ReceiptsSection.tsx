// Pagina Soldi › Ricevute (redesign 2b-7): registro ufficiale, "Nuova ricevuta", annullamento, regole 730, esportazione.
// Le ricevute si emettono sempre nella finestra di emissione già esistente (ReceiptModal), aperta da App.
import { useEffect, useMemo, useState, type JSX } from 'react';
import { AlertTriangle } from 'lucide-react';
import type { AssociationProfile, CashTransaction, IssuedReceipt, Member } from '../types';
import { formatCurrency, t, tPlural } from '../i18n';
import { Icon } from '../ui/Icon';
import { SidePanel } from '../ui/SidePanel';
import { useToast } from '../ui/Toast';
import { DESKTOP_QUERY, useMediaQuery } from '../navigation/useMediaQuery';
import { exportReceiptsRegistryToExcel } from '../utils/export';
import { detectReceiptNumberGaps, formatReceiptNumber, nextReceiptProgressive } from '../utils/receipts';
import { ReceiptsHeader } from './ReceiptsHeader';
import { NO_RECEIPT_FILTERS, ReceiptsFilterBar } from './ReceiptsFilterBar';
import { RECEIPTS_PAGE_SIZE, ReceiptsList, type ReceiptRowHandlers } from './ReceiptsList';
import { CancelReceiptForm, NewReceiptForm, NumberingRulesForm, type NewReceiptChoice } from './ReceiptForms';
import {
  EditPaperReceiptForm,
  PaperReceiptsForm,
  type PaperReceiptPatch,
  type PaperReceiptsSubmit,
} from './PaperReceiptsForm';
import {
  filterReceipts,
  numberingRulesFormFor,
  receiptYears,
  registryTotals,
  type ReceiptFilters,
} from './receiptsRegistry';

/** Ultima richiesta "Nuova ricevuta" eseguita: se la pagina si rimonta, non si riapre. */
let lastReceiptsRequest = 0;
let lastPaperRequest = 0;

/** Esito di «Registra le ricevute» (null = l'app non ha salvato, es. sola lettura). */
export interface PaperReceiptsResult {
  receiptIds: string[];
  transactionIds: string[];
  numbers: string[];
  withoutCash: number;
}

export interface ReceiptsSectionProps {
  profile: AssociationProfile;
  members: Member[];
  receipts: IssuedReceipt[];
  transactions: CashTransaction[];
  onUpdateProfile(profile: AssociationProfile): void;
  onCancelReceipt(receiptId: string, reason: string): void;
  /** "Annulla" dopo un annullamento: la ricevuta torna emessa. */
  onRestoreReceipt(receiptId: string): void;
  onReopenReceipt(receipt: IssuedReceipt): void;
  onResendReceipt(receipt: IssuedReceipt): void;
  onNewReceiptForMember(member: Member): void;
  onNewReceiptForTransaction(transaction: CashTransaction): void;
  onOpenTemplates(): void;
  /** Dalla ricerca delle funzioni e dalla guida: apre "Nuova ricevuta". */
  newReceiptRequest?: number | null;
  /** Pacchetto E-1: ricevute scritte su carta. */
  onRegisterPaperReceipts(value: PaperReceiptsSubmit): PaperReceiptsResult | null;
  /** «Annulla» dopo la registrazione: toglie solo le ricevute e le entrate appena aggiunte. */
  onRemovePaperReceipts(receiptIds: string[], transactionIds: string[]): void;
  /** Salva solo i campi indicati; restituisce quelli di prima (per «Annulla»), null se non salvato. */
  onUpdatePaperReceipt(receiptId: string, patch: PaperReceiptPatch): PaperReceiptPatch | null;
  /** Dalla ricerca delle funzioni e dalla guida: apre «Ricevute cartacee». */
  paperReceiptsRequest?: number | null;
}

export function ReceiptsSection(props: ReceiptsSectionProps): JSX.Element {
  const { profile, receipts } = props;
  const isDesktop = useMediaQuery(DESKTOP_QUERY);
  const toast = useToast();
  const [filters, setFiltersState] = useState<ReceiptFilters>(NO_RECEIPT_FILTERS);
  const [limit, setLimit] = useState(RECEIPTS_PAGE_SIZE);
  const [cancelling, setCancelling] = useState<IssuedReceipt | null>(null);
  const [isNewOpen, setIsNewOpen] = useState(false);
  const [isRulesOpen, setIsRulesOpen] = useState(false);
  const [isPaperOpen, setIsPaperOpen] = useState(false);
  const [completing, setCompleting] = useState<IssuedReceipt | null>(null);

  const setFilters = (f: ReceiptFilters) => {
    setFiltersState(f);
    setLimit(RECEIPTS_PAGE_SIZE);
  };

  useEffect(() => {
    const seq = props.newReceiptRequest;
    if (!seq || seq <= lastReceiptsRequest) return;
    lastReceiptsRequest = seq;
    setIsNewOpen(true);
  }, [props.newReceiptRequest]);

  useEffect(() => {
    const seq = props.paperReceiptsRequest;
    if (!seq || seq <= lastPaperRequest) return;
    lastPaperRequest = seq;
    setIsPaperOpen(true);
  }, [props.paperReceiptsRequest]);

  const years = useMemo(() => receiptYears(receipts, profile.activeYear), [receipts, profile.activeYear]);
  const rows = useMemo(() => filterReceipts(receipts, filters), [receipts, filters]);
  const totals = useMemo(() => registryTotals(receipts), [receipts]);
  const gapYear = filters.year === 'ALL' ? profile.activeYear : filters.year;
  const gaps = useMemo(() => detectReceiptNumberGaps(receipts, gapYear), [receipts, gapYear]);
  const nextNumber = formatReceiptNumber(
    nextReceiptProgressive(receipts, profile.activeYear),
    profile.activeYear,
    profile.receiptNumberFormat,
  );

  const handlers: ReceiptRowHandlers = {
    onReopen: props.onReopenReceipt,
    onResend: props.onResendReceipt,
    onCancel: setCancelling,
    onComplete: setCompleting,
  };

  const handleCancel = (reason: string) => {
    if (!cancelling) return;
    const { id, number } = cancelling;
    props.onCancelReceipt(id, reason);
    setCancelling(null);
    toast.show({
      message: t('receipts.cancel.done', { number }),
      tone: 'success',
      undo: () => props.onRestoreReceipt(id),
    });
  };

  const handlePaper = (value: PaperReceiptsSubmit) => {
    const result = props.onRegisterPaperReceipts(value);
    if (!result) return;
    setIsPaperOpen(false);
    const count = result.receiptIds.length;
    const numbers =
      result.numbers.length > 6 ? `${result.numbers[0]} … ${result.numbers.at(-1)}` : result.numbers.join(', ');
    const parts = [tPlural('receipts.paper.done', count, { numbers })];
    if (result.transactionIds.length > 0) parts.push(tPlural('receipts.paper.doneCash', result.transactionIds.length));
    const message =
      parts.join(' ') +
      (result.withoutCash > 0 ? `. ${tPlural('receipts.paper.withoutCash', result.withoutCash)}` : '');
    toast.show({
      message,
      tone: 'success',
      undo: () => props.onRemovePaperReceipts(result.receiptIds, result.transactionIds),
    });
  };

  const handleComplete = (patch: PaperReceiptPatch) => {
    if (!completing) return;
    const { id, number } = completing;
    const before = props.onUpdatePaperReceipt(id, patch);
    if (!before) return;
    setCompleting(null);
    toast.show({
      message: t('receipts.paper.edit.done', { number }),
      tone: 'success',
      undo: () => props.onUpdatePaperReceipt(id, before),
    });
  };

  const handleNew = (choice: NewReceiptChoice) => {
    setIsNewOpen(false);
    if (choice.kind === 'member') props.onNewReceiptForMember(choice.member);
    else props.onNewReceiptForTransaction(choice.transaction);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-col gap-1">
          <p className="text-sm text-muted-foreground tabular-nums" data-testid="receipts-summary">
            {[
              tPlural('receipts.summary.issued', totals.issued),
              tPlural('receipts.summary.cancelled', totals.cancelled),
              t('receipts.summary.amount', { amount: formatCurrency(totals.amount) }),
            ].join(' · ')}
          </p>
          <p className="text-sm font-medium tabular-nums">
            {t('receipts.header.next', { year: profile.activeYear, number: nextNumber })}
          </p>
        </div>
        <ReceiptsHeader
          onNewReceipt={() => setIsNewOpen(true)}
          onExport={() =>
            void exportReceiptsRegistryToExcel({
              receipts: rows,
              associationName: profile.name,
              filterYear: filters.year,
            })
          }
          onOpenRules={() => setIsRulesOpen(true)}
          onOpenTemplates={props.onOpenTemplates}
          onOpenPaper={() => setIsPaperOpen(true)}
        />
      </div>

      {gaps.length > 0 && (
        <div
          role="status"
          className="flex items-start gap-3 rounded-card border border-border bg-warning-soft p-4 text-sm"
        >
          <Icon icon={AlertTriangle} tone="warning" />
          <p>{t('receipts.gaps', { year: gapYear, numbers: gaps.join(', ') })}</p>
        </div>
      )}

      <section
        id="receipts-registry-panel"
        data-testid="receipts-registry"
        className="rounded-card border border-border bg-surface"
      >
        <ReceiptsFilterBar filters={filters} years={years} onChange={setFilters} />
        <ReceiptsList
          rows={rows}
          total={receipts.length}
          isDesktop={isDesktop}
          limit={limit}
          onShowMore={() => setLimit((l) => l + RECEIPTS_PAGE_SIZE)}
          handlers={handlers}
          onClearFilters={() => setFilters(NO_RECEIPT_FILTERS)}
          onNewReceipt={() => setIsNewOpen(true)}
        />
      </section>

      <SidePanel
        open={cancelling !== null}
        title={t('receipts.cancel.title', { number: cancelling?.number ?? '' })}
        onClose={() => setCancelling(null)}
      >
        {cancelling && (
          <CancelReceiptForm
            key={cancelling.id}
            receipt={cancelling}
            onSubmit={handleCancel}
            onCancel={() => setCancelling(null)}
          />
        )}
      </SidePanel>

      <SidePanel open={isNewOpen} title={t('receipts.new.title')} onClose={() => setIsNewOpen(false)}>
        {isNewOpen && (
          <NewReceiptForm
            members={props.members}
            transactions={props.transactions}
            receipts={receipts}
            onSubmit={handleNew}
            onCancel={() => setIsNewOpen(false)}
          />
        )}
      </SidePanel>

      <SidePanel open={isPaperOpen} title={t('receipts.paper.title')} onClose={() => setIsPaperOpen(false)}>
        {isPaperOpen && (
          <PaperReceiptsForm
            receipts={receipts}
            activeYear={profile.activeYear}
            numberFormat={profile.receiptNumberFormat}
            onSubmit={handlePaper}
            onCancel={() => setIsPaperOpen(false)}
          />
        )}
      </SidePanel>

      <SidePanel
        open={completing !== null}
        title={t('receipts.paper.edit.title', { number: completing?.number ?? '' })}
        onClose={() => setCompleting(null)}
      >
        {completing && (
          <EditPaperReceiptForm
            key={completing.id}
            receipt={completing}
            onSubmit={handleComplete}
            onCancel={() => setCompleting(null)}
          />
        )}
      </SidePanel>

      <SidePanel open={isRulesOpen} title={t('receipts.rules.title')} onClose={() => setIsRulesOpen(false)}>
        {isRulesOpen && (
          <NumberingRulesForm
            initial={numberingRulesFormFor(profile.receiptNumberFormat, profile.taxDeductionRules)}
            year={profile.activeYear}
            onSubmit={(r) => {
              props.onUpdateProfile({
                ...profile,
                receiptNumberFormat: r.receiptNumberFormat,
                taxDeductionRules: r.taxDeductionRules,
              });
              setIsRulesOpen(false);
              toast.show({ message: t('receipts.rules.saved'), tone: 'success' });
            }}
            onCancel={() => setIsRulesOpen(false)}
          />
        )}
      </SidePanel>
    </div>
  );
}
