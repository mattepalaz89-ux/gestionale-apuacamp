// Pacchetto E-3: la scheda «Compenso», una sola per tutta l'app. Si apre da Staff, dal report dell'evento e
// dalla Cassa (nuovo compenso o modifica di uno già registrato): stesse regole, stesse soglie, stesso movimento.
import { useMemo, type JSX } from 'react';
import { UserPlus } from 'lucide-react';
import type { AssociationProfile, CashTransaction, EventItem, Member, StaffMember } from '../types';
import { t } from '../i18n';
import { Button } from '../ui/Button';
import { SidePanel } from '../ui/SidePanel';
import { currentYear, todayIso } from '../utils/dates';
import { calculateStaffAnnualSummary, DEFAULT_STAFF_THRESHOLDS } from '../utils/staff';
import { StaffPaymentForm, type PaymentEventOption } from './StaffForms';
import {
  emptyPaymentForm,
  paymentFormFrom,
  paymentTransaction,
  updatedPaymentTransaction,
  type PaymentForm,
  type StaffPaymentRequest,
} from './staffPage';

export interface StaffPaymentPanelProps {
  /** La richiesta aperta; `seq` cambia a ogni apertura (il modulo riparte da capo). */
  request: { seq: number; request: StaffPaymentRequest } | null;
  staff: StaffMember[];
  transactions: CashTransaction[];
  events: EventItem[];
  /** Pacchetto E-4: per l'avviso sulla tessera del collaboratore. */
  members?: Member[];
  profile: AssociationProfile;
  /** Nuovo compenso: il movimento creato, o niente se l'app ha rifiutato la modifica. */
  onCreate(tx: Omit<CashTransaction, 'id'>): CashTransaction | void;
  /** Modifica: `false` se l'app rifiuta la modifica. */
  onUpdate(tx: CashTransaction, previous: CashTransaction): boolean;
  /** Nessun collaboratore: porta a «Nuovo collaboratore». */
  onNewStaffMember(): void;
  onClose(): void;
  /** Solo per le prove. */
  now?: Date;
}

export function StaffPaymentPanel(props: StaffPaymentPanelProps): JSX.Element {
  const { request, staff, transactions, events, profile } = props;
  const now = props.now ?? new Date();
  const today = todayIso(now);
  const year = profile.activeYear || currentYear(now);
  const req = request?.request ?? null;
  const editing = req?.mode === 'edit' ? (transactions.find((tx) => tx.id === req.txId) ?? null) : null;
  const thresholds = useMemo(
    () => ({ ...DEFAULT_STAFF_THRESHOLDS, ...(profile.staffThresholds || {}) }),
    [profile.staffThresholds],
  );
  // In modifica le soglie si calcolano senza il compenso che si sta cambiando.
  const summaries = useMemo(() => {
    const others = editing ? transactions.filter((tx) => tx.id !== editing.id) : transactions;
    return staff.map((s) => calculateStaffAnnualSummary(s, others, year, thresholds));
  }, [staff, transactions, editing, year, thresholds]);
  const eventOptions: PaymentEventOption[] = useMemo(
    () =>
      [...events]
        .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0))
        .map((ev) => ({ id: ev.id, name: ev.name, date: ev.date })),
    [events],
  );

  const open = req !== null && (req.mode === 'new' || editing !== null);
  let initial: PaymentForm | null = null;
  if (req?.mode === 'new') {
    const prefill = req.prefill ?? {};
    const staffId =
      prefill.staffId && staff.some((s) => s.id === prefill.staffId) ? prefill.staffId : (staff[0]?.id ?? '');
    initial = { ...emptyPaymentForm(staffId, profile, today, staff), ...prefill, staffId };
  } else if (editing) {
    initial = paymentFormFrom(editing, profile);
  }

  const submit = (form: PaymentForm) => {
    if (editing && initial) {
      if (props.onUpdate(updatedPaymentTransaction(editing, initial, form, staff), editing)) props.onClose();
      return;
    }
    if (props.onCreate(paymentTransaction(form, staff))) props.onClose();
  };

  return (
    <SidePanel
      open={open}
      title={t(req?.mode === 'edit' ? 'staff.pay.editTitle' : 'staff.pay.title')}
      onClose={props.onClose}
    >
      {open &&
        initial &&
        (staff.length === 0 ? (
          <div className="flex flex-col items-start gap-4">
            <p className="text-sm">{t('staff.pay.noStaff')}</p>
            <Button icon={UserPlus} onClick={props.onNewStaffMember}>
              {t('staff.header.newMember')}
            </Button>
          </div>
        ) : (
          <StaffPaymentForm
            key={request?.seq}
            mode={req?.mode === 'edit' ? 'edit' : 'new'}
            initial={initial}
            staff={staff}
            summaries={summaries}
            thresholds={thresholds}
            profile={profile}
            events={eventOptions}
            members={props.members}
            suggestedAmount={req?.mode === 'new' ? req.suggestedAmount : undefined}
            onSubmit={submit}
            onCancel={props.onClose}
          />
        ))}
    </SidePanel>
  );
}
