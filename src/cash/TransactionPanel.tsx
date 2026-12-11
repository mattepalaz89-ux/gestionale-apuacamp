// Pannello "Registra incasso / spesa" (redesign 2b-2a, spec §7.4 flusso 4, CAS-18): quattro campi visibili,
// il resto in "Altri dettagli". In modifica (2b-2c) è lo stesso pannello, con gli id della finestra di oggi.
import { useId, useRef, useState, type FormEvent, type JSX } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { Button } from '../ui/Button';
import { CONTROL_CLASS, Field } from '../ui/Field';
import { Icon } from '../ui/Icon';
import { SidePanel } from '../ui/SidePanel';
import { t, type MessageKey } from '../i18n';
import type {
  AssociationProfile,
  CashCategory,
  EventItem,
  Member,
  PaymentMethod,
  StaffMember,
  StaffPaymentKind,
} from '../types';
import { formatEventDate } from '../events/format';
import { useFocusFirstError } from '../events/formParts';
import type { FormErrors } from '../events/reportForms';
import {
  CASH_CATEGORIES,
  PAYMENT_METHODS,
  categoryName,
  methodName,
  showAccountField,
  shownAccountId,
  validateTransaction,
  withMethod,
  withType,
  type TransactionFormValues,
  type TransactionKind,
} from './transactionForm';

type ErrorField = 'amount' | 'description' | 'date';

export interface TransactionPanelProps {
  open: boolean;
  /** Valori di partenza; per ripartire da capo si cambia la `key` del pannello. */
  initial: TransactionFormValues;
  today: string;
  profile: AssociationProfile;
  members: Member[];
  staff: StaffMember[];
  events: EventItem[];
  onSubmit(v: TransactionFormValues): void;
  onClose(): void;
  /** 'edit': "Modifica movimento" e "Salva modifiche" (redesign 2b-2c). */
  mode?: 'new' | 'edit';
  /** Apre "Altri dettagli" all'avvio (es. "Associa a un evento"). */
  initialDetailsOpen?: boolean;
}

/** Gli id di oggi: quelli del modulo nuovo e quelli della finestra di modifica. */
const IDS = {
  new: { amount: 'input-cashflow-new-amount', event: 'select-cashflow-new-event' },
  edit: {
    amount: 'input-cashflow-edit-amount',
    event: 'select-cashflow-edit-event',
    date: 'input-cashflow-edit-date',
    description: 'input-cashflow-edit-description',
    submit: 'btn-cashflow-save-edit',
  },
} as const;

const KINDS: TransactionKind[] = ['income', 'expense'];
const STAFF_KINDS: { value: StaffPaymentKind; label: MessageKey }[] = [
  { value: 'compenso_sportivo', label: 'cash.form.kindSport' },
  { value: 'rimborso_spese', label: 'cash.form.kindExpenses' },
];

/** "Altri dettagli" parte aperto se qualcosa lì dentro è già scritto. */
function hasDetails(v: TransactionFormValues, today: string): boolean {
  return Boolean(v.accountId || v.memberId || v.staffId || v.relatedEventId || v.date !== today);
}

export function TransactionPanel(props: TransactionPanelProps): JSX.Element {
  const { open, initial, today, profile, onSubmit, onClose, mode = 'new' } = props;
  const ids: { amount: string; event: string; date?: string; description?: string; submit?: string } = IDS[mode];
  const [v, setV] = useState(initial);
  const [errors, setErrors] = useState<FormErrors<ErrorField>>({});
  const [attempt, setAttempt] = useState(0);
  const [detailsOpen, setDetailsOpen] = useState(() => Boolean(props.initialDetailsOpen) || hasDetails(initial, today));
  const formRef = useRef<HTMLFormElement>(null);
  const detailsId = useId();
  useFocusFirstError(formRef, attempt);

  const update = (next: TransactionFormValues, field?: ErrorField) => {
    setV(next);
    if (field && errors[field]) setErrors((e) => ({ ...e, [field]: undefined }));
  };
  const err = (key: ErrorField) => (errors[key] ? t(errors[key] as MessageKey) : undefined);
  const newTitle = t(v.type === 'income' ? 'cash.form.titleIncome' : 'cash.form.titleExpense');
  const title = mode === 'edit' ? t('cash.form.titleEdit') : newTitle;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const found = validateTransaction(v);
    setErrors(found);
    if (Object.keys(found).length > 0) {
      if (found.date) setDetailsOpen(true);
      setAttempt((n) => n + 1);
      return;
    }
    onSubmit(v);
  };

  return (
    <SidePanel open={open} title={title} onClose={onClose}>
      {/* Chiuso, il pannello resta nella pagina (il focus torna al pulsante) ma senza il modulo. */}
      {open && (
        <form ref={formRef} onSubmit={submit} noValidate className="flex flex-col gap-4">
          <div
            role="group"
            aria-label={t('cash.form.type')}
            className="grid grid-cols-2 gap-1 rounded-control bg-surface-muted p-1"
          >
            {KINDS.map((kind) => (
              <button
                key={kind}
                type="button"
                aria-pressed={v.type === kind}
                onClick={() => update(withType(v, kind, profile))}
                className={
                  'min-h-11 rounded-control text-base font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus ' +
                  (v.type === kind
                    ? 'bg-surface text-foreground shadow-sm'
                    : 'text-muted-foreground hover:text-foreground')
                }
              >
                {t(kind === 'income' ? 'cash.form.income' : 'cash.form.expense')}
              </button>
            ))}
          </div>

          <Field id={ids.amount} label={t('cash.form.amount')} error={err('amount')}>
            {(c) => (
              <input
                {...c}
                type="text"
                inputMode="decimal"
                autoComplete="off"
                className={CONTROL_CLASS}
                value={v.amount}
                onChange={(e) => update({ ...v, amount: e.target.value }, 'amount')}
              />
            )}
          </Field>
          <Field label={t('cash.form.category')}>
            {(c) => (
              <select
                {...c}
                className={CONTROL_CLASS}
                value={v.category}
                onChange={(e) => update({ ...v, category: e.target.value as CashCategory })}
              >
                {CASH_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {categoryName(cat)}
                  </option>
                ))}
              </select>
            )}
          </Field>
          <Field label={t('cash.form.method')}>
            {(c) => (
              <select
                {...c}
                className={CONTROL_CLASS}
                value={v.method}
                onChange={(e) => update(withMethod(v, e.target.value as PaymentMethod, profile))}
              >
                {PAYMENT_METHODS.map((m) => (
                  <option key={m} value={m}>
                    {methodName(m)}
                  </option>
                ))}
              </select>
            )}
          </Field>
          <Field
            id={ids.description}
            label={t('cash.form.description')}
            hint={t('cash.form.descriptionHint')}
            error={err('description')}
          >
            {(c) => (
              <input
                {...c}
                type="text"
                className={CONTROL_CLASS}
                value={v.description}
                onChange={(e) => update({ ...v, description: e.target.value }, 'description')}
              />
            )}
          </Field>

          <div className="flex flex-col gap-4 border-t border-border pt-4">
            <button
              type="button"
              aria-expanded={detailsOpen}
              aria-controls={detailsId}
              onClick={() => setDetailsOpen((o) => !o)}
              className="flex min-h-11 items-center justify-between gap-2 rounded-control px-1 text-base font-medium text-foreground hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
            >
              {t('cash.form.more')}
              <Icon icon={detailsOpen ? ChevronUp : ChevronDown} />
            </button>
            {detailsOpen && (
              <div id={detailsId} className="flex flex-col gap-4">
                <Details {...props} v={v} update={update} dateError={err('date')} ids={ids} />
              </div>
            )}
          </div>

          <div className="flex flex-wrap justify-end gap-2 border-t border-border pt-4">
            <Button variant="secondary" onClick={onClose}>
              {t('common.actions.cancel')}
            </Button>
            <Button type="submit" id={ids.submit}>
              {mode === 'edit' ? t('cash.form.saveEdit') : newTitle}
            </Button>
          </div>
        </form>
      )}
    </SidePanel>
  );
}

function Details({
  v,
  update,
  dateError,
  profile,
  members,
  staff,
  events,
  ids,
}: TransactionPanelProps & {
  v: TransactionFormValues;
  update(next: TransactionFormValues, field?: ErrorField): void;
  dateError?: string;
  ids: { event: string; date?: string };
}): JSX.Element {
  // In modifica, un socio o un collaboratore tolto dall'elenco resta scelto (e il nome della persona resta).
  const memberMissing = Boolean(v.memberId) && !members.some((m) => m.id === v.memberId);
  const staffMissing = Boolean(v.staffId) && !staff.some((s) => s.id === v.staffId);
  const accountLabel =
    v.method === 'Paypal'
      ? t(v.type === 'expense' ? 'cash.form.accountPaypalExpense' : 'cash.form.accountPaypalIncome')
      : t('cash.form.account');

  return (
    <>
      <Field id={ids.date} label={t('cash.form.date')} error={dateError}>
        {(c) => (
          <input
            {...c}
            type="date"
            className={CONTROL_CLASS}
            value={v.date}
            onChange={(e) => update({ ...v, date: e.target.value }, 'date')}
          />
        )}
      </Field>
      {showAccountField(v, profile) && (
        <Field label={accountLabel}>
          {(c) => (
            <select
              {...c}
              className={CONTROL_CLASS}
              value={shownAccountId(v, profile)}
              onChange={(e) => update({ ...v, accountId: e.target.value })}
            >
              <option value="banca">{t('cash.accounts.bank')}</option>
              <option value="paypal">{t('cash.accounts.paypal')}</option>
              <option value="cassa">{t('cash.accounts.cash')}</option>
              {(profile.customPaymentAccounts ?? []).map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </select>
          )}
        </Field>
      )}
      <Field label={t('cash.form.member')}>
        {(c) => (
          <select
            {...c}
            className={CONTROL_CLASS}
            value={v.memberId}
            onChange={(e) => update({ ...v, memberId: e.target.value })}
          >
            <option value="">{t('cash.form.noMember')}</option>
            {memberMissing && <option value={v.memberId}>{t('cash.form.memberMissing')}</option>}
            {members.map((m) => (
              <option key={m.id} value={m.id}>
                {m.membershipCardNumber
                  ? t('cash.form.memberWithCard', {
                      name: m.childName,
                      card: m.membershipCardNumber,
                    })
                  : m.childName}
              </option>
            ))}
          </select>
        )}
      </Field>
      {v.category === 'Staff' && staff.length > 0 && (
        <Field label={t('cash.form.staff')}>
          {(c) => (
            <select
              {...c}
              className={CONTROL_CLASS}
              value={v.staffId}
              onChange={(e) => update({ ...v, staffId: e.target.value })}
            >
              <option value="">{t('cash.form.noStaff')}</option>
              {staffMissing && <option value={v.staffId}>{t('cash.form.staffMissing')}</option>}
              {staff.map((s) => (
                <option key={s.id} value={s.id}>
                  {`${s.name} (${s.role})`}
                </option>
              ))}
            </select>
          )}
        </Field>
      )}
      {v.category === 'Staff' && v.staffId && (
        <Field label={t('cash.form.staffKind')}>
          {(c) => (
            <select
              {...c}
              className={CONTROL_CLASS}
              value={v.staffPaymentKind}
              onChange={(e) =>
                update({
                  ...v,
                  staffPaymentKind: e.target.value as StaffPaymentKind,
                })
              }
            >
              {STAFF_KINDS.map((k) => (
                <option key={k.value} value={k.value}>
                  {t(k.label)}
                </option>
              ))}
            </select>
          )}
        </Field>
      )}
      {events.length > 0 && (
        <Field id={ids.event} label={t('cash.form.event')} hint={t('cash.form.eventHint')}>
          {(c) => (
            <select
              {...c}
              className={CONTROL_CLASS}
              value={v.relatedEventId}
              onChange={(e) => update({ ...v, relatedEventId: e.target.value })}
            >
              <option value="">{t('cash.form.noEvent')}</option>
              {events.map((ev) => (
                <option key={ev.id} value={ev.id}>
                  {`${ev.name} (${formatEventDate(ev.date)})`}
                </option>
              ))}
            </select>
          )}
        </Field>
      )}
    </>
  );
}
