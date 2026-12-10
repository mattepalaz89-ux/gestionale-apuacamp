// Compensi dello staff per l'evento (redesign 2b-1d): registra un compenso individuale, lista.
import { useState, type FormEvent, type JSX } from 'react';
import { AlertTriangle, Plus, Trash2 } from 'lucide-react';
import { Button, IconButton } from '../ui/Button';
import { CONTROL_CLASS, Field } from '../ui/Field';
import { Icon } from '../ui/Icon';
import { formatCurrency, t } from '../i18n';
import type { PaymentMethod, StaffMember, StaffPaymentKind } from '../types';
import type { EventEconomics } from './EventSummary';
import { formatEventDate } from './format';
import { STAFF_KINDS, STAFF_METHODS, methodLabel, validateStaffPay, type FormErrors, type StaffPayInput } from './reportForms';

export interface EventStaffPayProps {
  economics: EventEconomics;
  staff: StaffMember[];
  today: string;
  annualTotal(staffId: string): number | null;
  onRegisterStaffPay(v: StaffPayInput): void;
  onRemoveTransaction(txId: string, mode: 'delete'): void;
}

export function EventStaffPay({ economics: e, staff, today, annualTotal, onRegisterStaffPay, onRemoveTransaction }: EventStaffPayProps): JSX.Element {
  const [form, setForm] = useState<StaffPayInput>({
    workerId: staff[0]?.id ?? '', amount: '', kind: 'compenso_sportivo', method: 'Bonifico', date: today,
  });
  const [errors, setErrors] = useState<FormErrors<'workerId' | 'amount'>>({});
  // Il collaboratore scelto può sparire (eliminato in Staff): si torna al primo.
  const workerId = staff.some((s) => s.id === form.workerId) ? form.workerId : (staff[0]?.id ?? '');

  const set = <K extends keyof StaffPayInput>(key: K, value: StaffPayInput[K]) => {
    setForm((f) => ({ ...f, [key]: value }));
    if (key in errors) setErrors((x) => ({ ...x, [key]: undefined }));
  };

  const submit = (ev: FormEvent) => {
    ev.preventDefault();
    const values = { ...form, workerId };
    const found = validateStaffPay(values);
    setErrors(found);
    if (Object.keys(found).length > 0) return;
    onRegisterStaffPay(values);
    setForm((f) => ({ ...f, amount: '' }));
  };

  const over = e.remainingStaffBudget < 0;

  return (
    <section className="flex min-w-0 flex-col gap-4">
      <div className="flex items-baseline justify-between gap-2">
        <h4 className="text-base font-semibold text-foreground">{t('events.report.staff.title')}</h4>
        <span className="font-semibold text-foreground tabular-nums">{formatCurrency(e.totalStaffPaid)}</span>
      </div>
      {over ? (
        <p className="flex items-start gap-1 text-sm font-medium text-warning">
          <Icon icon={AlertTriangle} />
          {t('events.summary.overBudget', { amount: formatCurrency(-e.remainingStaffBudget) })}
        </p>
      ) : (
        <p className="text-sm text-muted-foreground">
          {t('events.report.staff.budget', {
            total: formatCurrency(e.netToDivide),
            paid: formatCurrency(e.totalStaffPaid),
            left: formatCurrency(e.remainingStaffBudget),
          })}
        </p>
      )}

      {staff.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t('events.report.staff.noStaff')}</p>
      ) : (
        <form onSubmit={submit} noValidate className="flex flex-col gap-3 rounded-control border border-border p-3">
          <p className="text-sm font-semibold text-foreground">{t('events.report.staff.add')}</p>
          <Field id="select-event-staff-worker" label={t('events.report.staff.worker')} error={errors.workerId && t(errors.workerId)}>
            {(c) => (
              <select {...c} className={CONTROL_CLASS} value={workerId} onChange={(ev) => set('workerId', ev.target.value)}>
                {staff.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.role ? `${w.name} (${w.role})` : w.name}
                  </option>
                ))}
              </select>
            )}
          </Field>
          <Field id="input-event-staff-comp-amount" label={t('events.report.staff.amount')} error={errors.amount && t(errors.amount)}>
            {(c) => (
              <input {...c} type="text" inputMode="decimal" className={CONTROL_CLASS} value={form.amount} onChange={(ev) => set('amount', ev.target.value)} />
            )}
          </Field>
          {e.remainingStaffBudget > 0 && (
            <Button variant="ghost" onClick={() => set('amount', String(e.remainingStaffBudget).replace('.', ','))}>
              {t('events.report.staff.useRemainder')}
            </Button>
          )}
          <div className="grid grid-cols-2 gap-3">
            <Field label={t('events.report.staff.kind')}>
              {(c) => (
                <select {...c} className={CONTROL_CLASS} value={form.kind} onChange={(ev) => set('kind', ev.target.value as StaffPaymentKind)}>
                  {STAFF_KINDS.map((k) => (
                    <option key={k.value} value={k.value}>
                      {t(k.label)}
                    </option>
                  ))}
                </select>
              )}
            </Field>
            <Field label={t('events.report.staff.method')}>
              {(c) => (
                <select {...c} className={CONTROL_CLASS} value={form.method} onChange={(ev) => set('method', ev.target.value as PaymentMethod)}>
                  {STAFF_METHODS.map((m) => (
                    <option key={m} value={m}>
                      {t(methodLabel(m))}
                    </option>
                  ))}
                </select>
              )}
            </Field>
          </div>
          <Field label={t('events.report.staff.date')}>
            {(c) => <input {...c} type="date" className={CONTROL_CLASS} value={form.date} onChange={(ev) => set('date', ev.target.value)} />}
          </Field>
          <Button id="btn-register-event-staff-comp" type="submit" variant="secondary" icon={Plus}>
            {t('events.report.staff.submit')}
          </Button>
        </form>
      )}

      {e.eventStaffTransactions.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t('events.report.staff.empty')}</p>
      ) : (
        <ul className="flex flex-col divide-y divide-border">
          {e.eventStaffTransactions.map((tx) => {
            const worker = staff.find((s) => s.id === tx.staffId);
            const name = worker ? worker.name : tx.description;
            const year = worker ? annualTotal(worker.id) : null;
            return (
              <li key={tx.id} className="flex items-start justify-between gap-2 py-2">
                <div className="min-w-0">
                  <p className="break-words font-medium text-foreground">{name}</p>
                  <p className="text-sm text-muted-foreground">
                    {formatEventDate(tx.date)} · {tx.method}
                    {year !== null && ` · ${t('events.report.staff.yearTotal', { amount: formatCurrency(year) })}`}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  <span className="font-semibold text-foreground tabular-nums">{formatCurrency(tx.expense || 0)}</span>
                  <IconButton
                    icon={Trash2}
                    label={t('events.report.staff.remove', { name })}
                    onClick={() => onRemoveTransaction(tx.id, 'delete')}
                  />
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
