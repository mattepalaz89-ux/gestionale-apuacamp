// Pannello «Nuovo ordine» (redesign 2b-12, GAD-05): socio cercando per nome (facoltativo), articolo con il suo prezzo,
// pezzi, già pagato / consegnato e, se pagato, l'entrata in Cassa con la data.
import { useRef, useState, type FormEvent, type JSX } from 'react';
import type { GadgetItem, Member, PaymentMethod } from '../types';
import { Button } from '../ui/Button';
import { CONTROL_CLASS, Field } from '../ui/Field';
import { MemberPicker } from '../members/MemberPicker';
import { useFocusFirstError } from '../events/formParts';
import { formatCurrency, t } from '../i18n';
import { parseAmount } from '../staff/staffPage';
import {
  ORDER_PAYMENT_METHODS,
  orderFormForGadget,
  orderFormForMember,
  validateOrderForm,
  type OrderForm,
  type OrderFormErrors,
} from './gadgetsPage';

type TextKey = 'childName' | 'parentName' | 'parentEmail' | 'parentPhone' | 'variant' | 'quantity' | 'unitPrice';

export function GadgetOrderForm({
  initial,
  gadgets,
  members,
  onSubmit,
  onCancel,
}: {
  initial: OrderForm;
  gadgets: GadgetItem[];
  members: Member[];
  onSubmit(form: OrderForm): void;
  onCancel(): void;
}): JSX.Element {
  const [form, setForm] = useState(initial);
  const [errors, setErrors] = useState<OrderFormErrors>({});
  const formRef = useRef<HTMLFormElement>(null);
  const [attempt, setAttempt] = useState(0);
  useFocusFirstError(formRef, attempt);

  const set = <K extends keyof OrderForm>(key: K, value: OrderForm[K]) => {
    setForm((f) => ({ ...f, [key]: value }));
    if (key in errors) setErrors((e) => ({ ...e, [key]: undefined }));
  };
  const err = (k: keyof OrderFormErrors) => {
    const key = errors[k];
    return key && t(key);
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const found = validateOrderForm(form, gadgets);
    setErrors(found);
    if (Object.keys(found).length > 0) {
      setAttempt((n) => n + 1);
      return;
    }
    onSubmit(form);
  };

  const gadget = gadgets.find((g) => g.id === form.gadgetId);
  const quantity = Number(form.quantity);
  const price = parseAmount(form.unitPrice);
  const total = Number.isFinite(quantity * price) ? quantity * price : 0;

  const input = (
    key: TextKey,
    id: string,
    label: string,
    opts: { type?: string; required?: boolean; hint?: string; decimal?: boolean; numeric?: boolean } = {},
  ) => (
    <Field id={id} label={label} hint={opts.hint} required={opts.required} error={err(key as keyof OrderFormErrors)}>
      {(c) => (
        <input
          {...c}
          type={opts.type ?? 'text'}
          inputMode={opts.decimal ? 'decimal' : opts.numeric ? 'numeric' : undefined}
          className={CONTROL_CLASS}
          value={form[key]}
          onChange={(e) => set(key, e.target.value)}
        />
      )}
    </Field>
  );
  const check = (key: 'isPaid' | 'isDelivered' | 'registerInCash', id: string, label: string) => (
    <label className="flex min-h-11 items-center gap-3 text-sm font-medium">
      <input
        id={id}
        type="checkbox"
        className="size-4 accent-primary"
        checked={form[key]}
        onChange={(e) => set(key, e.target.checked)}
      />
      {label}
    </label>
  );

  return (
    <form ref={formRef} onSubmit={submit} noValidate className="flex flex-col gap-6">
      <Field id="input-gadget-order-member" label={t('gadgets.order.member')} hint={t('gadgets.order.memberHint')}>
        {(c) => (
          <MemberPicker
            control={c}
            members={members}
            value={form.memberId}
            optionLabel={(m) => t('gadgets.order.memberOption', { child: m.childName, parent: m.parentName })}
            onChange={(id) => {
              setForm((f) => orderFormForMember(f, id ? members.find((m) => m.id === id) : undefined));
              if (id) setErrors((e) => ({ ...e, childName: undefined }));
            }}
          />
        )}
      </Field>
      {input('childName', 'input-gadget-order-child', t('gadgets.order.childName'), { required: true })}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        {input('parentName', 'input-gadget-order-parent', t('gadgets.order.parentName'))}
        {input('parentPhone', 'input-gadget-order-phone', t('gadgets.order.parentPhone'), { type: 'tel' })}
      </div>
      {input('parentEmail', 'input-gadget-order-email', t('gadgets.order.parentEmail'), { type: 'email' })}

      <Field
        id="select-gadget-order-item"
        label={t('gadgets.order.gadget')}
        required
        hint={gadgets.length === 0 && !err('gadgetId') ? t('gadgets.order.gadgetError') : undefined}
        error={err('gadgetId')}
      >
        {(c) => (
          <select
            {...c}
            className={CONTROL_CLASS}
            value={form.gadgetId}
            onChange={(e) => {
              setForm((f) =>
                orderFormForGadget(
                  f,
                  gadgets.find((g) => g.id === e.target.value),
                ),
              );
              setErrors((x) => ({ ...x, unitPrice: undefined }));
            }}
          >
            {gadgets.map((g) => (
              <option key={g.id} value={g.id}>
                {t('gadgets.order.gadgetOption', { name: g.name, price: formatCurrency(g.unitPrice) })}
              </option>
            ))}
          </select>
        )}
      </Field>
      {input('variant', 'input-gadget-order-variant', t('gadgets.order.variant'), {
        hint: gadget?.variants ? t('gadgets.order.variantHint', { variants: gadget.variants }) : undefined,
      })}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        {input('quantity', 'input-gadget-order-quantity', t('gadgets.order.quantity'), {
          required: true,
          numeric: true,
        })}
        {input('unitPrice', 'input-gadget-order-price', t('gadgets.order.unitPrice'), {
          required: true,
          decimal: true,
        })}
      </div>
      <p className="text-sm font-semibold tabular-nums" data-testid="gadget-order-total">
        {t('gadgets.order.total', { amount: formatCurrency(total) })}
      </p>

      <div className="flex flex-col gap-1">
        {check('isPaid', 'check-gadget-order-paid', t('gadgets.order.isPaid'))}
        {check('isDelivered', 'check-gadget-order-delivered', t('gadgets.order.isDelivered'))}
      </div>
      {form.isPaid && (
        <div className="flex flex-col gap-4 rounded-card bg-surface-muted p-4">
          <Field id="select-gadget-order-method" label={t('gadgets.order.method')}>
            {(c) => (
              <select
                {...c}
                className={CONTROL_CLASS}
                value={form.paymentMethod}
                onChange={(e) => set('paymentMethod', e.target.value as PaymentMethod)}
              >
                {ORDER_PAYMENT_METHODS.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            )}
          </Field>
          {check('registerInCash', 'check-gadget-order-cash', t('gadgets.order.registerInCash'))}
          {form.registerInCash && (
            <Field id="input-gadget-order-date" label={t('gadgets.order.cashDate')} error={err('cashDate')}>
              {(c) => (
                <input
                  {...c}
                  type="date"
                  className={CONTROL_CLASS}
                  value={form.cashDate}
                  onChange={(e) => set('cashDate', e.target.value)}
                />
              )}
            </Field>
          )}
        </div>
      )}

      <Field id="textarea-gadget-order-notes" label={t('gadgets.order.notes')}>
        {(c) => (
          <textarea
            {...c}
            rows={2}
            className={CONTROL_CLASS}
            value={form.notes}
            onChange={(e) => set('notes', e.target.value)}
          />
        )}
      </Field>
      <div className="flex flex-wrap justify-end gap-2">
        <Button variant="secondary" onClick={onCancel}>
          {t('common.actions.close')}
        </Button>
        <Button id="btn-gadget-order-save" type="submit">
          {t('gadgets.order.save')}
        </Button>
      </div>
    </form>
  );
}
