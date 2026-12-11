// Quota, sconto e buono di un iscritto (redesign 2b-1f, EVE-27): modulo nel pannello laterale di EventsView.
import { useRef, useState, type FormEvent, type JSX } from 'react';
import { Button } from '../ui/Button';
import { CONTROL_CLASS, Field, type FieldControlProps } from '../ui/Field';
import { formatCurrency, t, type MessageKey } from '../i18n';
import type { EventDiscountType } from '../types';
import { discountPreview, validateDiscount, type DiscountFormField, type DiscountFormValues } from './discountForm';
import { useFocusFirstError } from './formParts';
import type { FormErrors } from './reportForms';

export interface DiscountFormProps {
  initial: DiscountFormValues;
  /** Buono usabile (credito del socio + buono già usato); 0 = nessun campo buono. */
  available: number;
  /** Id del datalist con le diciture di sconto salvate. */
  labelsListId: string;
  onSubmit(v: DiscountFormValues): void;
  onCancel(): void;
}

const DISCOUNTS: EventDiscountType[] = ['none', 'fixed', 'percent'];

export function DiscountForm({ initial, available, labelsListId, onSubmit, onCancel }: DiscountFormProps): JSX.Element {
  const [v, setV] = useState(initial);
  const [errors, setErrors] = useState<FormErrors<DiscountFormField>>({});
  const [attempt, setAttempt] = useState(0);
  const formRef = useRef<HTMLFormElement>(null);
  useFocusFirstError(formRef, attempt);

  const set = <K extends keyof DiscountFormValues>(key: K, value: DiscountFormValues[K]) => {
    setV({ ...v, [key]: value });
    if (errors[key as DiscountFormField]) setErrors((e) => ({ ...e, [key]: undefined }));
  };
  const err = (key: DiscountFormField) => (errors[key] ? t(errors[key] as MessageKey) : undefined);
  const preview = discountPreview(v);
  const amountInput = (key: DiscountFormField) => (c: FieldControlProps) => (
    <input {...c} type="text" inputMode="decimal" className={CONTROL_CLASS} value={v[key]} onChange={(e) => set(key, e.target.value)} />
  );

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const found = validateDiscount(v, available);
    setErrors(found);
    if (Object.keys(found).length > 0) {
      setAttempt((n) => n + 1);
      return;
    }
    onSubmit(v);
  };

  return (
    <form ref={formRef} onSubmit={submit} noValidate className="flex flex-col gap-4">
      <Field label={t('events.discountForm.basePrice')} error={err('basePrice')}>
        {amountInput('basePrice')}
      </Field>
      <Field label={t('events.eventForm.discountType')}>
        {(c) => (
          <select
            {...c}
            className={CONTROL_CLASS}
            value={v.discountType}
            onChange={(e) => set('discountType', e.target.value as EventDiscountType)}
          >
            {DISCOUNTS.map((d) => (
              <option key={d} value={d}>
                {t(`events.eventForm.discountTypes.${d}`)}
              </option>
            ))}
          </select>
        )}
      </Field>
      {v.discountType !== 'none' && (
        <div className="grid gap-3 sm:grid-cols-2">
          <Field
            label={t(v.discountType === 'percent' ? 'events.eventForm.discountValuePercent' : 'events.eventForm.discountValueFixed')}
            error={err('discountValue')}
          >
            {amountInput('discountValue')}
          </Field>
          <Field label={t('events.eventForm.discountLabel')}>
            {(c) => (
              <input {...c} type="text" list={labelsListId} className={CONTROL_CLASS} value={v.discountLabel} onChange={(e) => set('discountLabel', e.target.value)} />
            )}
          </Field>
        </div>
      )}
      {available > 0 && (
        <Field
          label={t('events.discountForm.voucher')}
          hint={t('events.bookingForm.voucherHint', { amount: formatCurrency(available) })}
          error={err('voucher')}
        >
          {amountInput('voucher')}
        </Field>
      )}
      <div className="flex flex-col gap-1 rounded-control border border-border bg-surface-muted p-3">
        <p className="text-sm text-muted-foreground">
          {t('events.discountForm.breakdown', {
            base: formatCurrency(preview.basePrice),
            discount: formatCurrency(preview.discountAmount),
            voucher: formatCurrency(preview.voucherApplied),
          })}
        </p>
        <p className="text-base font-semibold text-foreground">{t('events.bookingForm.due', { amount: formatCurrency(preview.finalNetPrice) })}</p>
      </div>
      <div className="flex flex-wrap justify-end gap-2">
        <Button variant="secondary" onClick={onCancel}>
          {t('common.actions.cancel')}
        </Button>
        <Button type="submit">{t('events.discountForm.submit')}</Button>
      </div>
    </form>
  );
}
