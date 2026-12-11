// Pannello "Nuova spesa ricorrente" (redesign 2b-2d, RIC-03): modelli pronti, campi con gli id di oggi, errori in chiaro.
import { useId, useRef, useState, type FormEvent, type JSX } from 'react';
import { Button } from '../ui/Button';
import { CONTROL_CLASS, Field } from '../ui/Field';
import { SidePanel } from '../ui/SidePanel';
import { formatCurrency, t, type MessageKey } from '../i18n';
import type { CashCategory, PaymentMethod, RecurringExpenseDurationMode, RecurringExpenseFrequency } from '../types';
import { CheckField, useFocusFirstError } from '../events/formParts';
import type { FormErrors } from '../events/reportForms';
import {
  FREQUENCIES,
  RECURRING_PRESETS,
  frequencyName,
  recurringFormTotal,
  validateRecurring,
  withPreset,
  type RecurringErrorField,
  type RecurringFormValues,
  type RecurringPresetKey,
} from './recurringForm';
import { CASH_CATEGORIES, PAYMENT_METHODS, categoryName, methodName } from './transactionForm';

export interface RecurringPanelProps {
  open: boolean;
  year: number;
  /** Valori di partenza; per ripartire da capo si cambia la `key` del pannello. */
  initial: RecurringFormValues;
  onSubmit(v: RecurringFormValues): void;
  onClose(): void;
}

const DURATIONS: { value: RecurringExpenseDurationMode; label: MessageKey }[] = [
  { value: 'numero_rate', label: 'cash.recurring.form.durationInstallments' },
  { value: 'fino_a_data', label: 'cash.recurring.form.durationUntil' },
  { value: 'indeterminata', label: 'cash.recurring.form.durationEndless' },
];

/** Il primo modello tiene l'id di oggi. */
const PRESET_IDS: Partial<Record<RecurringPresetKey, string>> = { sixMonths: 'preset-recurring-6-months' };

export function RecurringPanel({ open, year, initial, onSubmit, onClose }: RecurringPanelProps): JSX.Element {
  const [v, setV] = useState(initial);
  const [errors, setErrors] = useState<FormErrors<RecurringErrorField>>({});
  const [attempt, setAttempt] = useState(0);
  const formRef = useRef<HTMLFormElement>(null);
  const durationName = useId();
  useFocusFirstError(formRef, attempt);

  const update = (next: RecurringFormValues, field?: RecurringErrorField) => {
    setV(next);
    if (field && errors[field]) setErrors((e) => ({ ...e, [field]: undefined }));
  };
  const err = (key: RecurringErrorField) => (errors[key] ? t(errors[key] as MessageKey) : undefined);
  const total = recurringFormTotal(v);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const found = validateRecurring(v);
    setErrors(found);
    if (Object.keys(found).length > 0) {
      setAttempt((n) => n + 1);
      return;
    }
    onSubmit(v);
  };

  return (
    <SidePanel open={open} title={t('cash.recurring.form.title')} onClose={onClose}>
      {open && (
        <form ref={formRef} onSubmit={submit} noValidate className="flex flex-col gap-4">
          <fieldset className="flex flex-col gap-2">
            <legend className="mb-2 text-sm font-medium text-foreground">{t('cash.recurring.form.presets')}</legend>
            <div className="flex flex-wrap gap-2">
              {(Object.keys(RECURRING_PRESETS) as RecurringPresetKey[]).map((key) => (
                <Button
                  key={key}
                  id={PRESET_IDS[key]}
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    setV(withPreset(v, key));
                    setErrors({});
                  }}
                >
                  {t(RECURRING_PRESETS[key].label)}
                </Button>
              ))}
            </div>
          </fieldset>

          <Field
            id="input-recurring-title"
            label={t('cash.recurring.form.description')}
            hint={t('cash.recurring.form.descriptionHint')}
            error={err('title')}
            required
          >
            {(c) => (
              <input
                {...c}
                type="text"
                className={CONTROL_CLASS}
                value={v.title}
                onChange={(e) => update({ ...v, title: e.target.value }, 'title')}
              />
            )}
          </Field>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field id="input-recurring-amount" label={t('cash.recurring.form.amount')} error={err('amount')} required>
              {(c) => (
                <input
                  {...c}
                  type="text"
                  inputMode="decimal"
                  autoComplete="off"
                  className={`${CONTROL_CLASS} tabular-nums`}
                  value={v.amount}
                  onChange={(e) => update({ ...v, amount: e.target.value }, 'amount')}
                />
              )}
            </Field>
            <Field id="select-recurring-frequency" label={t('cash.recurring.form.frequency')}>
              {(c) => (
                <select
                  {...c}
                  className={CONTROL_CLASS}
                  value={v.frequency}
                  onChange={(e) => update({ ...v, frequency: e.target.value as RecurringExpenseFrequency })}
                >
                  {FREQUENCIES.map((f) => (
                    <option key={f} value={f}>
                      {frequencyName(f)}
                    </option>
                  ))}
                </select>
              )}
            </Field>
          </div>

          <Field label={t('cash.recurring.form.startDate')} error={err('startDate')} required>
            {(c) => (
              <input
                {...c}
                type="date"
                className={CONTROL_CLASS}
                value={v.startDate}
                onChange={(e) => update({ ...v, startDate: e.target.value }, 'startDate')}
              />
            )}
          </Field>

          <fieldset className="flex flex-col gap-2">
            <legend className="mb-2 text-sm font-medium text-foreground">{t('cash.recurring.form.duration')}</legend>
            {DURATIONS.map((d) => (
              <label
                key={d.value}
                className="flex min-h-11 cursor-pointer items-center gap-3 text-base text-foreground"
              >
                <input
                  type="radio"
                  name={durationName}
                  className="size-5 shrink-0 accent-primary"
                  checked={v.durationMode === d.value}
                  onChange={() => update({ ...v, durationMode: d.value })}
                />
                <span>{t(d.label)}</span>
              </label>
            ))}
          </fieldset>

          {v.durationMode === 'numero_rate' && (
            <Field
              id="input-recurring-installments"
              label={t('cash.recurring.form.installments')}
              hint={
                total !== null
                  ? t('cash.recurring.form.installmentsTotal', { amount: formatCurrency(total) })
                  : undefined
              }
              error={err('installments')}
              required
            >
              {(c) => (
                <input
                  {...c}
                  type="text"
                  inputMode="numeric"
                  autoComplete="off"
                  className={`${CONTROL_CLASS} tabular-nums`}
                  value={v.installments}
                  onChange={(e) => update({ ...v, installments: e.target.value }, 'installments')}
                />
              )}
            </Field>
          )}
          {v.durationMode === 'fino_a_data' && (
            <Field label={t('cash.recurring.form.endDate')} error={err('endDate')} required>
              {(c) => (
                <input
                  {...c}
                  type="date"
                  className={CONTROL_CLASS}
                  value={v.endDate}
                  onChange={(e) => update({ ...v, endDate: e.target.value }, 'endDate')}
                />
              )}
            </Field>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t('cash.recurring.form.category')}>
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
            <Field label={t('cash.recurring.form.method')}>
              {(c) => (
                <select
                  {...c}
                  className={CONTROL_CLASS}
                  value={v.method}
                  onChange={(e) => update({ ...v, method: e.target.value as PaymentMethod })}
                >
                  {PAYMENT_METHODS.map((m) => (
                    <option key={m} value={m}>
                      {methodName(m)}
                    </option>
                  ))}
                </select>
              )}
            </Field>
          </div>

          <CheckField
            label={t('cash.recurring.form.registerNow', { year })}
            checked={v.registerNow}
            onChange={(registerNow) => update({ ...v, registerNow })}
          />

          <div className="flex flex-col-reverse gap-2 border-t border-border pt-4 sm:flex-row sm:justify-end">
            <Button variant="ghost" onClick={onClose}>
              {t('common.actions.cancel')}
            </Button>
            <Button id="btn-save-recurring-expense" type="submit">
              {t('cash.recurring.form.save')}
            </Button>
          </div>
        </form>
      )}
    </SidePanel>
  );
}
