// Pagina Persone › Staff e compensi (redesign 2b-9): collaboratori con le soglie del D.Lgs. 36/2021,
// «Registra compenso», registro dei pagamenti con quietanza. Prende il posto di StaffView.
import { useEffect, useMemo, useRef, useState, type JSX } from 'react';
import { Link2, Plus, SlidersHorizontal, UserPlus } from 'lucide-react';
import type {
  AssociationProfile,
  CashTransaction,
  StaffMember,
  StaffPaymentKind,
  StaffThresholdsConfig,
} from '../types';
import { formatCurrency, t, tPlural } from '../i18n';
import { Button } from '../ui/Button';
import { Icon } from '../ui/Icon';
import { MoreMenu } from '../ui/MoreMenu';
import { SidePanel } from '../ui/SidePanel';
import { useToast } from '../ui/Toast';
import { DESKTOP_QUERY, useMediaQuery } from '../navigation/useMediaQuery';
import { currentYear, formatIsoToDisplay, todayIso } from '../utils/dates';
import { newId } from '../utils/ids';
import { printHtmlDocument } from '../utils/printImage';
import { calculateStaffAnnualSummary, DEFAULT_STAFF_THRESHOLDS, findLegacyUnlinkedStaffPayments } from '../utils/staff';
import { StaffCards, type StaffCardHandlers } from './StaffCards';
import { STAFF_PAYMENTS_PAGE_SIZE, StaffPayments } from './StaffPayments';
import { LegacyLinkForm, QuietanzaPanel, StaffMemberForm, StaffPaymentForm, ThresholdsFormPanel } from './StaffForms';
import {
  emptyPaymentForm,
  emptyStaffForm,
  filterStaffPayments,
  legacyLinksFor,
  paymentTransaction,
  staffFormFor,
  staffMemberFromForm,
  thresholdsFormFor,
  thresholdsFromForm,
} from './staffPage';

/** Ultime richieste dalla ricerca già eseguite: se la pagina si rimonta, non si riaprono. */
const lastRequests = { pay: 0, member: 0, thresholds: 0 };

export interface StaffSectionProps {
  staff: StaffMember[];
  transactions: CashTransaction[];
  profile: AssociationProfile;
  onAddTransaction(tx: Omit<CashTransaction, 'id'>): void;
  onAddStaffMember(member: StaffMember): void;
  onUpdateStaffMember(member: StaffMember): void;
  onDeleteStaffMember(id: string): void;
  /** «Annulla» dopo l'eliminazione: rimette il collaboratore e ricollega i suoi pagamenti. */
  onRestoreStaffMember(member: StaffMember, index: number, txIds: string[]): void;
  onLinkLegacyStaffPayments(
    links: { transactionId: string; staffId: string; staffPaymentKind: StaffPaymentKind }[],
  ): void;
  onUpdateThresholds(thresholds: StaffThresholdsConfig): void;
  payRequest?: number | null;
  newMemberRequest?: number | null;
  thresholdsRequest?: number | null;
  /** Solo per le prove. */
  now?: Date;
}

type Panel =
  | { kind: 'member'; member: StaffMember | null }
  | { kind: 'pay'; staffId: string }
  | { kind: 'thresholds' }
  | { kind: 'legacy' }
  | { kind: 'quietanza'; tx: CashTransaction };

function useRequest(seq: number | null | undefined, key: keyof typeof lastRequests, open: () => void) {
  useEffect(() => {
    if (!seq || seq <= lastRequests[key]) return;
    lastRequests[key] = seq;
    open();
    // La richiesta va eseguita una volta per numero: `open` cambia a ogni disegno.
  }, [seq]); // eslint-disable-line react-hooks/exhaustive-deps
}

export function StaffSection(props: StaffSectionProps): JSX.Element {
  const { staff, transactions, profile } = props;
  const toast = useToast();
  const isDesktop = useMediaQuery(DESKTOP_QUERY);
  const now = props.now ?? new Date();
  const today = todayIso(now);
  const year = profile.activeYear || currentYear(now);
  const thresholds = useMemo(
    () => ({ ...DEFAULT_STAFF_THRESHOLDS, ...(profile.staffThresholds || {}) }),
    [profile.staffThresholds],
  );
  const [panel, setPanel] = useState<Panel | null>(null);
  const [staffFilter, setStaffFilter] = useState('ALL');
  const [limit, setLimit] = useState(STAFF_PAYMENTS_PAGE_SIZE);
  const registryRef = useRef<HTMLDivElement>(null);

  const summaries = useMemo(
    () => staff.map((s) => calculateStaffAnnualSummary(s, transactions, year, thresholds)),
    [staff, transactions, year, thresholds],
  );
  const legacy = useMemo(() => findLegacyUnlinkedStaffPayments(staff, transactions), [staff, transactions]);
  const filter = staffFilter === 'ALL' || staff.some((s) => s.id === staffFilter) ? staffFilter : 'ALL';
  const rows = useMemo(() => filterStaffPayments(transactions, summaries, filter), [transactions, summaries, filter]);
  const paidThisYear = summaries.reduce((sum, s) => sum + s.totalAsdPaid, 0);
  const warnings = summaries.filter((s) => s.thresholdStatus !== 'ok').length;

  const openPay = (staffId = staff[0]?.id ?? '') => setPanel({ kind: 'pay', staffId });
  const openNewMember = () => setPanel({ kind: 'member', member: null });
  useRequest(props.payRequest, 'pay', () => openPay());
  useRequest(props.newMemberRequest, 'member', openNewMember);
  useRequest(props.thresholdsRequest, 'thresholds', () => setPanel({ kind: 'thresholds' }));

  const setFilter = (id: string) => {
    setStaffFilter(id);
    setLimit(STAFF_PAYMENTS_PAGE_SIZE);
  };

  const cardHandlers: StaffCardHandlers = {
    onPay: (s) => openPay(s.member.id),
    onShowPayments: (s) => {
      setFilter(s.member.id);
      registryRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    },
    onEdit: (s) => setPanel({ kind: 'member', member: s.member }),
    onDelete: (s) => {
      const index = staff.findIndex((m) => m.id === s.member.id);
      const member = staff[index];
      const txIds = transactions.filter((tx) => tx.staffId === member.id).map((tx) => tx.id);
      props.onDeleteStaffMember(member.id);
      toast.show({
        message: t('staff.toast.deleted', { name: member.name }),
        tone: 'success',
        undo: () => props.onRestoreStaffMember(member, index, txIds),
      });
    },
  };

  const panelTitle = !panel
    ? ''
    : panel.kind === 'member'
      ? panel.member
        ? t('staff.form.editTitle', { name: panel.member.name })
        : t('staff.form.newTitle')
      : panel.kind === 'pay'
        ? t('staff.pay.title')
        : panel.kind === 'thresholds'
          ? t('staff.thresholds.title')
          : panel.kind === 'legacy'
            ? t('staff.legacy.action')
            : t('staff.payments.quietanzaFor', {
                date: formatIsoToDisplay(panel.tx.date),
                name:
                  (panel.tx.staffId && staff.find((s) => s.id === panel.tx.staffId)?.name) ||
                  panel.tx.relatedMemberName ||
                  '',
              });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground tabular-nums" data-testid="staff-summary">
          {[
            tPlural('staff.summary.members', staff.length),
            t('staff.summary.paid', { year, amount: formatCurrency(paidThisYear) }),
            tPlural('staff.summary.warnings', warnings),
          ].join(' · ')}
        </p>
        <div data-testid="staff-header" className="flex flex-wrap items-center gap-2">
          <Button id="btn-staff-new-payment" icon={Plus} onClick={() => openPay()}>
            {t('staff.header.pay')}
          </Button>
          <Button id="btn-staff-new-member" variant="secondary" icon={UserPlus} onClick={openNewMember}>
            {t('staff.header.newMember')}
          </Button>
          <MoreMenu
            items={[
              {
                id: 'thresholds',
                domId: 'btn-staff-thresholds',
                label: t('staff.more.thresholds'),
                icon: SlidersHorizontal,
                onSelect: () => setPanel({ kind: 'thresholds' }),
              },
            ]}
          />
        </div>
      </div>

      {legacy.length > 0 && (
        <div
          role="status"
          className="flex flex-wrap items-center gap-3 rounded-card border border-border bg-warning-soft p-4 text-sm"
        >
          <Icon icon={Link2} tone="warning" />
          <p className="min-w-0 flex-1">{tPlural('staff.legacy.text', legacy.length)}</p>
          <Button id="btn-staff-legacy-open" variant="secondary" onClick={() => setPanel({ kind: 'legacy' })}>
            {t('staff.legacy.action')}
          </Button>
        </div>
      )}

      <StaffCards summaries={summaries} handlers={cardHandlers} />

      <div ref={registryRef}>
        <StaffPayments
          rows={rows}
          staff={staff}
          staffId={filter}
          onStaffId={setFilter}
          isDesktop={isDesktop}
          limit={limit}
          onShowMore={() => setLimit((l) => l + STAFF_PAYMENTS_PAGE_SIZE)}
          onQuietanza={(tx) => setPanel({ kind: 'quietanza', tx })}
        />
      </div>

      <SidePanel open={panel !== null} title={panelTitle} onClose={() => setPanel(null)}>
        {panel?.kind === 'member' && (
          <StaffMemberForm
            key={panel.member?.id ?? 'new'}
            initial={panel.member ? staffFormFor(panel.member, year) : emptyStaffForm()}
            year={year}
            onSubmit={(form) => {
              const member = staffMemberFromForm(form, panel.member, year, () => newId('st'));
              if (panel.member) props.onUpdateStaffMember(member);
              else props.onAddStaffMember(member);
              setPanel(null);
              toast.show({
                message: t(panel.member ? 'staff.toast.saved' : 'staff.toast.added', { name: member.name }),
                tone: 'success',
              });
            }}
            onCancel={() => setPanel(null)}
          />
        )}
        {panel?.kind === 'pay' &&
          (staff.length === 0 ? (
            <div className="flex flex-col items-start gap-4">
              <p className="text-sm">{t('staff.pay.noStaff')}</p>
              <Button icon={UserPlus} onClick={openNewMember}>
                {t('staff.header.newMember')}
              </Button>
            </div>
          ) : (
            <StaffPaymentForm
              key={panel.staffId}
              initial={emptyPaymentForm(panel.staffId, profile, today)}
              staff={staff}
              summaries={summaries}
              thresholds={thresholds}
              profile={profile}
              onSubmit={(form) => {
                const tx = paymentTransaction(form, staff);
                props.onAddTransaction(tx);
                setPanel(null);
                toast.show({ message: t('staff.pay.done', { name: tx.relatedMemberName || '' }), tone: 'success' });
              }}
              onCancel={() => setPanel(null)}
            />
          ))}
        {panel?.kind === 'thresholds' && (
          <ThresholdsFormPanel
            initial={thresholdsFormFor(thresholds)}
            onSubmit={(form) => {
              props.onUpdateThresholds(thresholdsFromForm(form));
              setPanel(null);
              toast.show({ message: t('staff.thresholds.saved'), tone: 'success' });
            }}
            onCancel={() => setPanel(null)}
          />
        )}
        {panel?.kind === 'legacy' && (
          <LegacyLinkForm
            matches={legacy}
            onSubmit={(ids) => {
              const links = legacyLinksFor(legacy, ids);
              props.onLinkLegacyStaffPayments(links);
              setPanel(null);
              toast.show({ message: tPlural('staff.legacy.done', links.length), tone: 'success' });
            }}
            onCancel={() => setPanel(null)}
          />
        )}
        {panel?.kind === 'quietanza' && (
          <QuietanzaPanel
            profile={profile}
            transaction={panel.tx}
            thresholds={thresholds}
            onPrint={(html, title) =>
              void printHtmlDocument(html, title).catch(() =>
                toast.show({ message: t('staff.quietanza.printError'), tone: 'danger' }),
              )
            }
          />
        )}
      </SidePanel>
    </div>
  );
}
