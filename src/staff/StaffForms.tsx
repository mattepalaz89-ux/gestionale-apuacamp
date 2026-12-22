// Pannelli di Staff e compensi (redesign 2b-9): collaboratore (STA-03, STA-07), compenso con soglie dal vivo
// (STA-04, T13), soglie (STA-02), collegamento dei pagamenti vecchi (STA-05), quietanza (STA-09).
import { useRef, useState, type FormEvent, type JSX } from 'react';
import { AlertTriangle, Printer } from 'lucide-react';
import type { AssociationProfile, CashTransaction, Member, StaffMember, StaffThresholdsConfig } from '../types';
import { MemberPicker } from '../members/MemberPicker';
import { Button } from '../ui/Button';
import { CONTROL_CLASS, Field } from '../ui/Field';
import { Icon } from '../ui/Icon';
import { formatCurrency, t } from '../i18n';
import { useFocusFirstError } from '../events/formParts';
import { formatIsoToDisplay } from '../utils/dates';
import { staffDefaultKind, type LegacyStaffPaymentMatch, type StaffAnnualSummary } from '../utils/staff';
import { quietanzaHtml } from './quietanza';
import {
  membershipNotice,
  membershipNoticeText,
  withLinkedMember,
  paymentWarning,
  projectedCompensation,
  STAFF_PAYMENT_KINDS,
  STAFF_PAYMENT_METHODS,
  validatePaymentForm,
  validateStaffForm,
  type PaymentForm,
  type PaymentFormErrors,
  type StaffForm,
  type StaffFormErrors,
  type ThresholdsForm,
} from './staffPage';

function Actions({ submitId, submitLabel, onCancel }: { submitId: string; submitLabel: string; onCancel(): void }) {
  return (
    <div className="flex flex-wrap justify-end gap-2">
      <Button variant="secondary" onClick={onCancel}>
        {t('common.actions.close')}
      </Button>
      <Button id={submitId} type="submit">
        {submitLabel}
      </Button>
    </div>
  );
}

function useErrorFocus() {
  const formRef = useRef<HTMLFormElement>(null);
  const [attempt, setAttempt] = useState(0);
  useFocusFirstError(formRef, attempt);
  return { formRef, retry: () => setAttempt((n) => n + 1) };
}

const memberOption = (m: Member): string =>
  m.membershipCardNumber ? `${m.childName} · ${t('staff.cards.card', { number: m.membershipCardNumber })}` : m.childName;

export function StaffMemberForm({
  initial,
  year,
  members = [],
  onSubmit,
  onCancel,
}: {
  initial: StaffForm;
  year: number;
  /** Pacchetto E-4: i soci, per collegare il collaboratore. */
  members?: Member[];
  onSubmit(form: StaffForm): void;
  onCancel(): void;
}): JSX.Element {
  const [form, setForm] = useState(initial);
  const [errors, setErrors] = useState<StaffFormErrors>({});
  const { formRef, retry } = useErrorFocus();
  const set = (key: keyof StaffForm, value: string) => {
    setForm((f) => ({ ...f, [key]: value }));
    if (key in errors) setErrors((e) => ({ ...e, [key]: undefined }));
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const found = validateStaffForm(form);
    setErrors(found);
    if (Object.keys(found).length > 0) return retry();
    onSubmit(form);
  };
  const text = (key: keyof StaffForm, id: string, label: string, type = 'text', required = false) => (
    <Field
      id={id}
      label={label}
      error={errors[key as keyof StaffFormErrors] && t(errors[key as keyof StaffFormErrors]!)}
      required={required}
    >
      {(c) => (
        <input
          {...c}
          type={type}
          className={CONTROL_CLASS}
          value={form[key]}
          onChange={(e) => set(key, e.target.value)}
        />
      )}
    </Field>
  );
  return (
    <form ref={formRef} onSubmit={submit} noValidate className="flex flex-col gap-6">
      <Field id="input-staff-member" label={t('staff.form.member')} hint={t('staff.form.memberHint')}>
        {(c) => (
          <MemberPicker
            control={c}
            members={members}
            value={members.some((m) => m.id === form.memberId) ? form.memberId : ''}
            onChange={(id) => setForm((f) => withLinkedMember(f, members.find((m) => m.id === id) ?? null, members))}
            optionLabel={memberOption}
          />
        )}
      </Field>
      {text('name', 'input-staff-name', t('staff.form.name'), 'text', true)}
      {text('role', 'input-staff-role', t('staff.form.role'))}
      <Field id="select-staff-default-kind" label={t('staff.form.defaultKind')}>
        {(c) => (
          <select
            {...c}
            className={CONTROL_CLASS}
            value={form.defaultKind}
            onChange={(e) => set('defaultKind', e.target.value)}
          >
            <option value="compenso_sportivo">{t('staff.kinds.compenso_sportivo')}</option>
            <option value="partita_iva">{t('staff.kinds.partita_iva')}</option>
          </select>
        )}
      </Field>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        {text('fiscalCode', 'input-staff-fiscal-code', t('staff.form.fiscalCode'))}
        {text('phone', 'input-staff-phone', t('staff.form.phone'), 'tel')}
      </div>
      {text('email', 'input-staff-email', t('staff.form.email'), 'email')}
      <Field
        id="input-staff-other-comp"
        label={t('staff.form.otherComp', { year })}
        hint={t('staff.form.otherHint')}
        error={errors.otherComp && t(errors.otherComp)}
      >
        {(c) => (
          <input
            {...c}
            type="text"
            inputMode="decimal"
            className={CONTROL_CLASS}
            value={form.otherComp}
            onChange={(e) => set('otherComp', e.target.value)}
          />
        )}
      </Field>
      {text('otherNotes', 'input-staff-other-notes', t('staff.form.otherNotes'))}
      <Actions submitId="btn-staff-save" submitLabel={t('staff.form.save')} onCancel={onCancel} />
    </form>
  );
}

/** Evento da collegare al compenso (solo quello che serve alla scelta). */
export interface PaymentEventOption {
  id: string;
  name: string;
  date: string;
}

export function StaffPaymentForm({
  initial,
  mode = 'new',
  staff,
  summaries,
  thresholds,
  profile,
  events = [],
  members,
  suggestedAmount,
  onSubmit,
  onCancel,
}: {
  initial: PaymentForm;
  mode?: 'new' | 'edit';
  staff: StaffMember[];
  /** Riepiloghi dell'anno senza il compenso che si sta modificando. */
  summaries: StaffAnnualSummary[];
  thresholds: StaffThresholdsConfig;
  profile: AssociationProfile;
  events?: PaymentEventOption[];
  /** Pacchetto E-4: con i soci, per il lavoro sportivo una riga se la tessera non vale alla data. */
  members?: Member[];
  /** Resto da dividere dell'evento: «Usa il resto». */
  suggestedAmount?: number;
  onSubmit(form: PaymentForm): void;
  onCancel(): void;
}): JSX.Element {
  const [form, setForm] = useState(initial);
  const [errors, setErrors] = useState<PaymentFormErrors>({});
  const { formRef, retry } = useErrorFocus();
  const set = <K extends keyof PaymentForm>(key: K, value: PaymentForm[K]) => {
    setForm((f) => ({ ...f, [key]: value }));
    if (key in errors) setErrors((e) => ({ ...e, [key]: undefined }));
  };
  // Cambiando collaboratore in un compenso nuovo, il tipo riparte dal suo tipo abituale.
  const pickStaff = (staffId: string) => {
    setForm((f) => ({
      ...f,
      staffId,
      kind: mode === 'new' ? staffDefaultKind(staff.find((s) => s.id === staffId)) : f.kind,
    }));
    if ('staffId' in errors) setErrors((e) => ({ ...e, staffId: undefined }));
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const found = validatePaymentForm(form, staff);
    setErrors(found);
    if (Object.keys(found).length > 0) return retry();
    onSubmit(form);
  };
  const member = staff.find((s) => s.id === form.staffId);
  const usual = member ? staffDefaultKind(member) : null;
  const summary = summaries.find((s) => s.member.id === form.staffId) ?? null;
  const counts = form.kind === 'compenso_sportivo';
  const membership = counts && members ? membershipNotice(member, members, form.date) : null;
  const total = projectedCompensation(summary, form.kind, form.amount);
  const warning = summary && counts ? paymentWarning(total, thresholds) : null;
  const eventMissing = form.eventId !== '' && !events.some((ev) => ev.id === form.eventId);
  return (
    <form ref={formRef} onSubmit={submit} noValidate className="flex flex-col gap-6">
      <Field
        id="select-staff-pay-worker"
        label={t('staff.pay.staff')}
        error={errors.staffId && t(errors.staffId)}
        required
      >
        {(c) => (
          <select {...c} className={CONTROL_CLASS} value={form.staffId} onChange={(e) => pickStaff(e.target.value)}>
            {!staff.some((s) => s.id === form.staffId) && <option value="">{t('staff.pay.staffError')}</option>}
            {staff.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name} ({s.role})
              </option>
            ))}
          </select>
        )}
      </Field>
      <fieldset className="flex flex-col gap-2" data-testid="staff-pay-kind">
        <legend className="mb-2 text-sm font-medium">{t('staff.pay.kind')}</legend>
        <div className="flex flex-wrap gap-2">
          {STAFF_PAYMENT_KINDS.map((k) => (
            <label
              key={k}
              className={`flex min-h-11 cursor-pointer items-center gap-2 rounded-control border px-3 ${
                form.kind === k ? 'border-primary bg-primary-soft' : 'border-border'
              }`}
            >
              <input
                id={`input-staff-pay-kind-${k}`}
                type="radio"
                name="staff-pay-kind"
                className="size-5 shrink-0 accent-primary"
                checked={form.kind === k}
                onChange={() => set('kind', k)}
              />
              {t(`staff.kinds.${k}`)}
            </label>
          ))}
        </div>
        {usual && form.kind !== 'rimborso_spese' && form.kind !== usual && (
          <p data-testid="staff-pay-usual" className="flex items-start gap-2 text-sm font-medium text-warning">
            <Icon icon={AlertTriangle} tone="warning" />
            {t('staff.pay.usual', { kind: t(`staff.kinds.${usual}`) })}
          </p>
        )}
        {membership && (
          <p data-testid="staff-pay-membership" className="flex items-start gap-2 text-sm font-medium text-warning">
            <Icon icon={AlertTriangle} tone="warning" />
            {membershipNoticeText(membership)}
          </p>
        )}
      </fieldset>
      {summary && (
        <section
          data-testid="staff-pay-thresholds"
          className="flex flex-col gap-2 rounded-card border border-border bg-surface-muted p-4 text-sm"
        >
          {counts ? (
            <>
              <h3 className="font-semibold">
                {t('staff.pay.situation', { year: summary.year, name: summary.member.name })}
              </h3>
              <p className="tabular-nums">
                {t('staff.pay.asd', { amount: formatCurrency(summary.asdCompensation) })} ·{' '}
                {t('staff.pay.other', { amount: formatCurrency(summary.otherAssociationsCompensation) })}
              </p>
              <p className="font-medium tabular-nums">
                {t('staff.pay.after', {
                  amount: formatCurrency(total),
                  limit: formatCurrency(thresholds.inpsExemption),
                })}
              </p>
            </>
          ) : (
            <p className="font-medium">{t('staff.pay.notCounted')}</p>
          )}
          {warning && (
            <p role="status" className="flex items-start gap-2 font-medium text-warning">
              <Icon icon={AlertTriangle} tone="warning" />
              {warning === 'irpef'
                ? t('staff.pay.irpef', { limit: formatCurrency(thresholds.irpefExemption) })
                : warning === 'inps'
                  ? t('staff.pay.inps', { limit: formatCurrency(thresholds.inpsExemption) })
                  : t('staff.pay.warning', {
                      percent: thresholds.warningPercent,
                      limit: formatCurrency(thresholds.inpsExemption),
                    })}
            </p>
          )}
        </section>
      )}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="flex flex-col gap-2">
          <Field
            id="input-staff-pay-amount"
            label={t('staff.pay.amount')}
            error={errors.amount && t(errors.amount)}
            required
          >
            {(c) => (
              <input
                {...c}
                type="text"
                inputMode="decimal"
                className={CONTROL_CLASS}
                value={form.amount}
                onChange={(e) => set('amount', e.target.value)}
              />
            )}
          </Field>
          {suggestedAmount !== undefined && suggestedAmount > 0 && (
            <Button
              id="btn-staff-pay-remainder"
              variant="ghost"
              onClick={() => set('amount', String(suggestedAmount).replace('.', ','))}
            >
              {t('staff.pay.useRemainder', { amount: formatCurrency(suggestedAmount) })}
            </Button>
          )}
        </div>
        <Field id="input-staff-pay-date" label={t('staff.pay.date')} error={errors.date && t(errors.date)} required>
          {(c) => (
            <input
              {...c}
              type="date"
              className={CONTROL_CLASS}
              value={form.date}
              onChange={(e) => set('date', e.target.value)}
            />
          )}
        </Field>
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Field id="select-staff-pay-method" label={t('staff.pay.method')}>
          {(c) => (
            <select
              {...c}
              className={CONTROL_CLASS}
              value={form.method}
              onChange={(e) => set('method', e.target.value as PaymentForm['method'])}
            >
              {STAFF_PAYMENT_METHODS.map((m) => (
                <option key={m} value={m}>
                  {t(`staff.methods.${m as 'Bonifico'}`)}
                </option>
              ))}
            </select>
          )}
        </Field>
        {form.method === 'Paypal' && (
          <Field id="select-staff-pay-account" label={t('staff.pay.account')}>
            {(c) => (
              <select
                {...c}
                className={CONTROL_CLASS}
                value={form.sourceAccount}
                onChange={(e) => set('sourceAccount', e.target.value)}
              >
                <option value="banca">{t('staff.accounts.banca')}</option>
                <option value="paypal">{t('staff.accounts.paypal')}</option>
                <option value="cassa">{t('staff.accounts.cassa')}</option>
                {(profile.customPaymentAccounts || []).map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>
            )}
          </Field>
        )}
      </div>
      {(events.length > 0 || form.eventId) && (
        <Field id="select-staff-pay-event" label={t('staff.pay.event')}>
          {(c) => (
            <select {...c} className={CONTROL_CLASS} value={form.eventId} onChange={(e) => set('eventId', e.target.value)}>
              <option value="">{t('staff.pay.noEvent')}</option>
              {eventMissing && <option value={form.eventId}>{t('staff.pay.eventMissing')}</option>}
              {events.map((ev) => (
                <option key={ev.id} value={ev.id}>
                  {ev.date ? `${ev.name} · ${formatIsoToDisplay(ev.date)}` : ev.name}
                </option>
              ))}
            </select>
          )}
        </Field>
      )}
      <Field id="input-staff-pay-notes" label={t('staff.pay.notes')}>
        {(c) => (
          <input
            {...c}
            type="text"
            className={CONTROL_CLASS}
            value={form.notes}
            onChange={(e) => set('notes', e.target.value)}
          />
        )}
      </Field>
      <Actions
        submitId="btn-staff-pay-save"
        submitLabel={t(mode === 'edit' ? 'staff.pay.saveEdit' : 'staff.pay.save')}
        onCancel={onCancel}
      />
    </form>
  );
}

export function ThresholdsFormPanel({
  initial,
  onSubmit,
  onCancel,
}: {
  initial: ThresholdsForm;
  onSubmit(form: ThresholdsForm): void;
  onCancel(): void;
}): JSX.Element {
  const [form, setForm] = useState(initial);
  const field = (key: keyof ThresholdsForm, id: string, label: string) => (
    <Field id={id} label={label}>
      {(c) => (
        <input
          {...c}
          type="text"
          inputMode="decimal"
          className={CONTROL_CLASS}
          value={form[key]}
          onChange={(e) => setForm((f) => ({ ...f, [key]: e.target.value }))}
        />
      )}
    </Field>
  );
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit(form);
      }}
      className="flex flex-col gap-6"
    >
      <p className="text-sm text-muted-foreground">{t('staff.thresholds.hint')}</p>
      {field('inps', 'input-staff-threshold-inps', t('staff.thresholds.inps'))}
      {field('irpef', 'input-staff-threshold-irpef', t('staff.thresholds.irpef'))}
      {field('warn', 'input-staff-threshold-warn', t('staff.thresholds.warn'))}
      <Actions submitId="btn-staff-thresholds-save" submitLabel={t('staff.thresholds.save')} onCancel={onCancel} />
    </form>
  );
}

export function LegacyLinkForm({
  matches,
  onSubmit,
  onCancel,
}: {
  matches: LegacyStaffPaymentMatch[];
  onSubmit(selectedIds: string[]): void;
  onCancel(): void;
}): JSX.Element {
  const [selected, setSelected] = useState<string[]>(() => matches.map((m) => m.transaction.id));
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (selected.length > 0) onSubmit(selected);
      }}
      className="flex flex-col gap-6"
    >
      <p className="text-sm text-muted-foreground">{t('staff.legacy.hint')}</p>
      <ul className="flex flex-col divide-y divide-border rounded-card border border-border">
        {matches.map((m) => {
          const id = m.transaction.id;
          return (
            <li key={id}>
              <label className="flex items-start gap-3 p-3 text-sm">
                <input
                  type="checkbox"
                  className="mt-1 size-4 shrink-0 accent-primary"
                  checked={selected.includes(id)}
                  onChange={(e) => setSelected((s) => (e.target.checked ? [...s, id] : s.filter((x) => x !== id)))}
                />
                <span className="flex min-w-0 flex-1 flex-col gap-1">
                  <span>
                    {formatIsoToDisplay(m.transaction.date)} · {m.transaction.description}
                  </span>
                  <span className="text-muted-foreground">
                    {t('staff.legacy.to', { name: m.staffMember.name, kind: t(`staff.kinds.${m.inferredKind}`) })}
                  </span>
                </span>
                <span className="font-medium tabular-nums">{formatCurrency(m.transaction.expense || 0)}</span>
              </label>
            </li>
          );
        })}
      </ul>
      <Actions
        submitId="btn-staff-legacy-confirm"
        submitLabel={t('staff.legacy.save', { count: selected.length })}
        onCancel={onCancel}
      />
    </form>
  );
}

export function QuietanzaPanel({
  profile,
  transaction,
  thresholds,
  onPrint,
}: {
  profile: AssociationProfile;
  transaction: CashTransaction;
  thresholds: StaffThresholdsConfig;
  onPrint(html: string, title: string): void;
}): JSX.Element {
  const html = quietanzaHtml(profile, transaction, thresholds);
  const title = `Quietanza ${formatIsoToDisplay(transaction.date)}`;
  return (
    <div className="flex flex-col gap-4">
      <iframe
        title={t('staff.quietanza.preview')}
        srcDoc={html}
        sandbox=""
        className="h-96 w-full rounded-card border border-border bg-surface"
      />
      <div className="flex justify-end">
        <Button id="btn-staff-quietanza-print" icon={Printer} onClick={() => onPrint(html, title)}>
          {t('staff.quietanza.print')}
        </Button>
      </div>
    </div>
  );
}
