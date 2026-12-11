// Pagina Andamento (redesign 2b-3): conti, report e statistiche calcolati dai dati di oggi (spec §6.1, §7.4).
import { useEffect, useMemo, useRef, useState, type JSX } from 'react';
import type {
  AssemblyMeeting,
  AssociationProfile,
  AssociationRole,
  CashTransaction,
  EventBooking,
  EventItem,
  GrantItem,
  IssuedReceipt,
  Member,
  StaffMember,
} from '../types';
import { calculateCashTotals } from '../utils/finance';
import type { NavTab } from '../navigation/sections';
import { downloadEmptyExcelTemplate } from '../utils/csvExcelImporter';
import { exportAccountingToExcel } from '../utils/export';
import { CriticalDeadlinesWidget } from './CriticalDeadlinesWidget';
import { useToast } from '../ui/Toast';
import { t } from '../i18n';
import {
  cardsOverview,
  focusMonth,
  latestTransactions,
  monthlySeries,
  pendingCollections,
  receiptsOverview,
  staffOverview,
  topCategories,
} from '../trend/overview';
import { TrendToolbar } from '../trend/TrendToolbar';
import { TrendSummary } from '../trend/TrendSummary';
import { NewYearNotice } from '../trend/NewYearNotice';
import { MonthlyChart } from '../trend/MonthlyChart';
import { CategoryBreakdown } from '../trend/CategoryBreakdown';
import { MembersOverview } from '../trend/MembersOverview';
import { StaffOverview } from '../trend/StaffOverview';
import { ReceiptsOverview } from '../trend/ReceiptsOverview';
import { RecentTransactions } from '../trend/RecentTransactions';

/** Ultima richiesta di esportazione eseguita: se la pagina si rimonta, il file non si riscarica. */
let lastExportRequest = 0;

interface DashboardViewProps {
  transactions: CashTransaction[];
  members: Member[];
  bookings: EventBooking[];
  events: EventItem[];
  profile: AssociationProfile;
  assemblies: AssemblyMeeting[];
  grants: GrantItem[];
  roles: AssociationRole[];
  staff: StaffMember[];
  receipts: IssuedReceipt[];
  initialFund: number;
  initialFundBank: number;
  initialFundCash: number;
  googleUserEmail: string | null;
  localFileName?: string | null;
  onConnectLocalFile?: () => void;
  onSaveLocalFile?: () => void;
  setActiveTab: (tab: NavTab) => void;
  onOpenReceiptsRegistry: () => void;
  onUpdateProfile: (profile: AssociationProfile) => void;
  onUpdateAssembly?: (assembly: AssemblyMeeting) => void;
  onAddGrant?: (grant: Omit<GrantItem, 'id'>) => void;
  onSelectMemberForReceipt: (member: Member) => void;
  /** Richiesta "Esporta contabilità" dalla ricerca o dalla guida (cambia a ogni richiesta). */
  exportRequest?: number | null;
}

export function DashboardView({
  transactions,
  members,
  bookings,
  profile,
  assemblies,
  grants,
  roles,
  staff,
  receipts,
  initialFund,
  initialFundBank,
  initialFundCash,
  setActiveTab,
  onOpenReceiptsRegistry,
  onUpdateProfile,
  onUpdateAssembly,
  onAddGrant,
  exportRequest = null,
}: DashboardViewProps): JSX.Element {
  const toast = useToast();
  const year = profile.activeYear;
  const [exporting, setExporting] = useState(false);

  const totals = calculateCashTotals(transactions, initialFund, initialFundBank, initialFundCash, {
    initialPaypal: profile.initialFundPaypal || 0,
    paymentAccounts: profile.paymentAccounts,
    paypalExpenseSourceAccount: profile.paypalExpenseSourceAccount,
    customPaymentAccounts: profile.customPaymentAccounts,
  });
  const series = useMemo(() => monthlySeries(transactions, year), [transactions, year]);
  const today = new Date();

  const handleExport = async () => {
    setExporting(true);
    try {
      await exportAccountingToExcel({
        transactions,
        initialFund,
        initialFundBank,
        initialFundCash,
        initialFundPaypal: profile.initialFundPaypal || 0,
        paymentAccounts: profile.paymentAccounts,
        paypalExpenseSourceAccount: profile.paypalExpenseSourceAccount,
        customPaymentAccounts: profile.customPaymentAccounts,
        fiscalYear: year,
        associationName: profile.name,
      });
      toast.show({ message: t('cash.status.excelDone', { year }), tone: 'success' });
    } catch {
      toast.show({ message: t('trend.exportError'), tone: 'danger' });
    } finally {
      setExporting(false);
    }
  };

  // La richiesta arriva una volta per numero: la funzione più recente sta in un ref.
  const exportRef = useRef(handleExport);
  exportRef.current = handleExport;
  useEffect(() => {
    if (!exportRequest || exportRequest <= lastExportRequest) return;
    lastExportRequest = exportRequest;
    void exportRef.current();
  }, [exportRequest]);

  const isEmptyYear = members.length === 0 && transactions.length === 0;

  return (
    <div className="flex flex-col gap-6">
      <div data-testid="trend-overview" className="flex flex-col gap-6">
        <TrendToolbar onExportExcel={() => void handleExport()} busy={exporting} />

        <TrendSummary
          totals={totals}
          year={year}
          incomeCount={transactions.filter((tx) => (tx.income || 0) > 0).length}
          pending={pendingCollections(bookings, members)}
          onOpenCash={() => setActiveTab('cashflow')}
          onOpenToday={() => setActiveTab('notifications')}
        />

        {isEmptyYear && (
          <NewYearNotice
            year={year}
            onDownloadTemplate={() => void downloadEmptyExcelTemplate('soci')}
            onOpenMembers={() => setActiveTab('members')}
          />
        )}

        <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
          <div className="flex flex-col gap-6 lg:col-span-7">
            <MonthlyChart year={year} months={series.months} undated={series.undated} focus={focusMonth(year, today)} />
            <CategoryBreakdown
              year={year}
              income={topCategories(transactions, 'income')}
              expense={topCategories(transactions, 'expense')}
            />
          </div>
          <div className="flex flex-col gap-6 lg:col-span-5">
            <MembersOverview
              overview={cardsOverview(members, profile, today)}
              onOpenCards={() => setActiveTab('cards')}
              onOpenMembers={() => setActiveTab('members')}
            />
            <StaffOverview
              overview={staffOverview(staff, transactions, year, profile.staffThresholds)}
              onOpenStaff={() => setActiveTab('staff')}
            />
            <ReceiptsOverview
              year={year}
              overview={receiptsOverview(receipts, year)}
              onOpenRegistry={onOpenReceiptsRegistry}
            />
            <RecentTransactions
              transactions={latestTransactions(transactions)}
              onOpenCash={() => setActiveTab('cashflow')}
            />
          </div>
        </div>
      </div>

      {/* Scadenze come oggi fino alla tappa "Oggi" (scelta 9 del piano 2b-3). */}
      <CriticalDeadlinesWidget
        profile={profile}
        assemblies={assemblies}
        grants={grants}
        roles={roles}
        onUpdateProfile={onUpdateProfile}
        onUpdateAssembly={onUpdateAssembly}
        onAddGrant={onAddGrant}
        setActiveTab={setActiveTab}
      />
    </div>
  );
}
