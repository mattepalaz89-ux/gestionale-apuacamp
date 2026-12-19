// Pagina Oggi (redesign 2b-4): cosa c'è da fare adesso — avvisi, prossimi eventi, scadenze più vicine (spec §6.1).
import { useEffect, useMemo, useRef, useState, type JSX } from 'react';
import type {
  AssemblyMeeting,
  AssociationProfile,
  AssociationRole,
  CashTransaction,
  DuplicateTransactionGroup,
  EventBooking,
  EventItem,
  GadgetOrder,
  GrantItem,
  IssuedReceipt,
  GiftVoucher,
  Member,
  NotificationItem,
  NotificationResolutionRecord,
  StaffMember,
} from '../types';
import {
  filterNotificationsByResolutions,
  generatePreEventBriefings,
  generateSystemNotifications,
} from '../utils/notifications';
import { buildCriticalYearDeadlines } from '../utils/criticalDeadlines';
import { calculateCashTotals } from '../utils/finance';
import { downloadEmptyExcelTemplate } from '../utils/csvExcelImporter';
import { todayIso } from '../utils/dates';
import type { NavTab } from '../navigation/sections';
import { useToast } from '../ui/Toast';
import { t } from '../i18n';
import {
  nearestDeadlines,
  postponedRecord,
  resolvedRecord,
  todaySummary,
  upcomingEvents,
  withRecord,
  type AlertFilter,
} from '../today/overview';
import { TodaySummary } from '../today/TodaySummary';
import { AlertList } from '../today/AlertList';
import { AlertItem } from '../today/AlertItem';
import { ResolvedArchive } from '../today/ResolvedArchive';
import { UpcomingEvents } from '../today/UpcomingEvents';
import { NextDeadlines } from '../today/NextDeadlines';
import { NewYearNotice } from '../trend/NewYearNotice';

/** Ultima richiesta "Avvisi risolti e rimandati" eseguita: se la pagina si rimonta, non si riapplica. */
let lastResolvedRequest = 0;
/** Ultima richiesta "Avvisi urgenti" (ricerca, pacchetto E-1). */
let lastUrgentRequest = 0;

interface NotificationsViewProps {
  members: Member[];
  events: EventItem[];
  bookings: EventBooking[];
  gadgetOrders: GadgetOrder[];
  roles: AssociationRole[];
  assemblies: AssemblyMeeting[];
  grants: GrantItem[];
  transactions?: CashTransaction[];
  duplicateGroups?: DuplicateTransactionGroup[];
  staff?: StaffMember[];
  receipts?: IssuedReceipt[];
  giftVouchers?: GiftVoucher[];
  profile: AssociationProfile;
  initialFund: number;
  initialFundBank: number;
  initialFundCash: number;
  onUpdateProfile: (profile: AssociationProfile) => void;
  ignoredDuplicateSignatures?: string[];
  onOpenDuplicatesModal?: () => void;
  onNavigateTab: (tab: NavTab) => void;
  /** Porta alla pagina Scadenze (elenco completo e scadenze manuali). */
  onOpenDeadlines: () => void;
  onSelectMember: (member: Member) => void;
  onSelectBooking: (booking: EventBooking) => void;
  /** Richiesta "Avvisi risolti e rimandati" dalla ricerca o dalla guida (cambia a ogni richiesta). */
  resolvedRequest?: number | null;
  /** Richiesta "Avvisi urgenti" dalla ricerca (pacchetto E-1). */
  urgentRequest?: number | null;
}

/** Destinazioni dei collegamenti degli avvisi: le stesse di prima, con le pagine nuove. */
const ACTIONABLE = new Set<NonNullable<NotificationItem['targetType']>>([
  'duplicate_group',
  'member',
  'booking',
  'event',
  'gadget_order',
  'governance',
  'grant',
  'staff',
  'custom_deadline',
]);

export function NotificationsView({
  members,
  events,
  bookings,
  gadgetOrders,
  roles,
  assemblies,
  grants,
  transactions = [],
  duplicateGroups = [],
  staff = [],
  receipts = [],
  giftVouchers = [],
  profile,
  initialFund,
  initialFundBank,
  initialFundCash,
  onUpdateProfile,
  ignoredDuplicateSignatures = [],
  onOpenDuplicatesModal,
  onNavigateTab,
  onOpenDeadlines,
  onSelectMember,
  onSelectBooking,
  resolvedRequest = null,
  urgentRequest = null,
}: NotificationsViewProps): JSX.Element {
  const toast = useToast();
  const [filter, setFilter] = useState<AlertFilter>('ALL');
  const [expandedId, setExpandedId] = useState<string | null>(null);

  // "Annulla" lavora sul profilo più recente, non su quello di quando l'azione è partita (Review Focus 1).
  const latest = useRef({ profile, onUpdateProfile });
  latest.current = { profile, onUpdateProfile };

  const rawNotifications = useMemo(
    () =>
      generateSystemNotifications(
        members,
        bookings,
        events,
        gadgetOrders,
        roles,
        assemblies,
        new Date(),
        grants,
        transactions,
        ignoredDuplicateSignatures,
        undefined,
        profile.customDeadlines || [],
        profile.completedDeadlineIds || [],
        profile.duplicateDetectionMode || 'strict',
        staff,
        profile.activeYear,
        profile.staffThresholds,
        duplicateGroups,
        receipts,
        giftVouchers,
      ),
    [
      members,
      bookings,
      events,
      gadgetOrders,
      roles,
      assemblies,
      grants,
      transactions,
      duplicateGroups,
      ignoredDuplicateSignatures,
      profile.customDeadlines,
      profile.completedDeadlineIds,
      profile.duplicateDetectionMode,
      staff,
      profile.activeYear,
      profile.staffThresholds,
      receipts,
      giftVouchers,
    ],
  );

  const { activeNotifications: notifications, resolvedOrPostponedList } = useMemo(
    () => filterNotificationsByResolutions(rawNotifications, profile.notificationResolutions || {}, new Date()),
    [rawNotifications, profile.notificationResolutions],
  );

  const briefings = useMemo(
    () => upcomingEvents(generatePreEventBriefings(events, bookings, members)),
    [events, bookings, members],
  );

  const deadlines = useMemo(
    () =>
      nearestDeadlines(
        buildCriticalYearDeadlines({
          activeYear: profile.activeYear,
          assemblies,
          grants,
          roles,
          completedDeadlineIds: profile.completedDeadlineIds || [],
          customDeadlines: profile.customDeadlines || [],
          deadlineOverrides: profile.deadlineOverrides || {},
        }).deadlines,
      ),
    [
      profile.activeYear,
      profile.completedDeadlineIds,
      profile.customDeadlines,
      profile.deadlineOverrides,
      assemblies,
      grants,
      roles,
    ],
  );

  const totals = calculateCashTotals(transactions, initialFund, initialFundBank, initialFundCash, {
    initialPaypal: profile.initialFundPaypal || 0,
    paymentAccounts: profile.paymentAccounts,
    paypalExpenseSourceAccount: profile.paypalExpenseSourceAccount,
    customPaymentAccounts: profile.customPaymentAccounts,
  });

  const changeFilter = (next: AlertFilter) => {
    setFilter(next);
    setExpandedId(null);
  };

  /** Specchietti in alto (pacchetto E-1): filtra gli avvisi e porta lì lo sguardo e il cursore. */
  const showAlerts = (next: AlertFilter) => {
    changeFilter(next);
    window.setTimeout(() => {
      const button = document.getElementById(`tab-notif-${next}`);
      button?.scrollIntoView({ block: 'center' });
      button?.focus();
    }, 0);
  };

  useEffect(() => {
    if (!urgentRequest || urgentRequest <= lastUrgentRequest) return;
    lastUrgentRequest = urgentRequest;
    showAlerts('URGENT');
    // Solo quando arriva una nuova richiesta.
  }, [urgentRequest]);

  // La richiesta arriva una volta per numero (come l'esportazione di Andamento).
  useEffect(() => {
    if (!resolvedRequest || resolvedRequest <= lastResolvedRequest) return;
    lastResolvedRequest = resolvedRequest;
    setFilter('RESOLVED_ARCHIVE');
    setExpandedId(null);
  }, [resolvedRequest]);

  /** Salva il record di un avviso e offre "Annulla", che rimette quello di prima (o nessuno). */
  const saveRecord = (id: string, record: NotificationResolutionRecord | undefined, message: string) => {
    const previous = profile.notificationResolutions?.[id];
    onUpdateProfile({ ...profile, notificationResolutions: withRecord(profile.notificationResolutions, id, record) });
    setExpandedId(null);
    toast.show({
      message,
      tone: 'success',
      undo: () => {
        const { profile: current, onUpdateProfile: update } = latest.current;
        update({ ...current, notificationResolutions: withRecord(current.notificationResolutions, id, previous) });
      },
    });
  };

  const actionLabel = (n: NotificationItem): string | null => {
    if (!n.targetType || !ACTIONABLE.has(n.targetType)) return null;
    if ((n.targetType === 'member' || n.targetType === 'booking' || n.targetType === 'custom_deadline') && !n.targetId)
      return null;
    return t(`today.alerts.action.${n.targetType as 'member'}`);
  };

  const runAction = (n: NotificationItem) => {
    switch (n.targetType) {
      case 'duplicate_group':
        if (onOpenDuplicatesModal) onOpenDuplicatesModal();
        else onNavigateTab('cashflow');
        return;
      case 'member': {
        const target = members.find((m) => m.id === n.targetId);
        if (target) onSelectMember(target);
        else onNavigateTab('members');
        return;
      }
      case 'booking': {
        const target = bookings.find((b) => b.id === n.targetId);
        if (target) onSelectBooking(target);
        else onNavigateTab('events');
        return;
      }
      case 'event':
        return onNavigateTab('events');
      case 'gadget_order':
        return onNavigateTab('gadgets');
      case 'governance':
        return onNavigateTab('governance');
      case 'grant':
        return onNavigateTab('grants');
      case 'staff':
        return onNavigateTab('staff');
      case 'custom_deadline':
        return onOpenDeadlines();
    }
  };

  const isEmptyYear = members.length === 0 && transactions.length === 0;

  return (
    <div data-testid="today-overview" className="flex flex-col gap-6">
      {isEmptyYear && (
        <NewYearNotice
          year={profile.activeYear}
          onDownloadTemplate={() => void downloadEmptyExcelTemplate('soci')}
          onOpenMembers={() => onNavigateTab('members')}
        />
      )}

      <TodaySummary
        summary={todaySummary(notifications, bookings)}
        totals={totals}
        onOpenCash={() => onNavigateTab('cashflow')}
        onShowAlerts={showAlerts}
      />

      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
        <div className="flex min-w-0 flex-col gap-6 lg:col-span-7">
          <AlertList
            notifications={notifications}
            archiveCount={resolvedOrPostponedList.length}
            filter={filter}
            onFilterChange={changeFilter}
            expandedId={expandedId}
            onToggle={(id) => setExpandedId((current) => (current === id ? null : id))}
            renderExpanded={(n) => (
              <AlertItem
                notification={n}
                actionLabel={actionLabel(n)}
                onAction={() => runAction(n)}
                onResolve={(note) =>
                  saveRecord(n.id, resolvedRecord(n.id, n.title, note, todayIso()), t('today.alerts.resolved'))
                }
                onPostpone={(until, note) =>
                  saveRecord(
                    n.id,
                    postponedRecord(n.id, n.title, until, note, todayIso()),
                    t('today.alerts.postponed', { date: until }),
                  )
                }
              />
            )}
            archive={
              <ResolvedArchive
                items={resolvedOrPostponedList}
                onReopen={(id) => saveRecord(id, undefined, t('today.alerts.reopened'))}
              />
            }
          />
        </div>
        <div className="flex min-w-0 flex-col gap-6 lg:col-span-5">
          <UpcomingEvents briefings={briefings} onOpenEvents={() => onNavigateTab('events')} />
          <NextDeadlines deadlines={deadlines} onOpenDeadlines={onOpenDeadlines} />
        </div>
      </div>
    </div>
  );
}
