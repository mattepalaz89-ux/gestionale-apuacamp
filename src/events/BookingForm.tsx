// Modulo "Aggiungi iscritto" (redesign 2b-1e, EVE-06): sta nel pannello laterale di EventsView.
import { useRef, useState, type FormEvent, type JSX } from 'react';
import { Button } from '../ui/Button';
import { CONTROL_CLASS, Field } from '../ui/Field';
import { formatCurrency, t, type MessageKey } from '../i18n';
import type { EventDiscountType, EventItem, Member, PaymentMethod } from '../types';
import {
  netPrice,
  validateBooking,
  withDeposit,
  withMember,
  withPricing,
  type BookingFormField,
  type BookingFormValues,
} from './bookingForm';
import { formatEventDate } from './format';
import { MemberPicker } from '../members/MemberPicker';
import { CheckField, FormGroup, useFocusFirstError } from './formParts';
import { COST_METHODS, methodLabel, type FormErrors } from './reportForms';

export interface BookingFormProps {
  event: EventItem;
  members: Member[];
  /** Credito dei buoni regalo per socio (pacchetto E-2). */
  voucherCredits: Record<string, number>;
  initial: BookingFormValues;
  /** Id del datalist con le diciture di sconto salvate. */
  labelsListId: string;
  onSubmit(v: BookingFormValues): void;
  onCancel(): void;
}

const DISCOUNTS: EventDiscountType[] = ['none', 'fixed', 'percent'];
const TEXTAREA = `${CONTROL_CLASS} py-2`;

export function BookingForm({ event, members, voucherCredits, initial, labelsListId, onSubmit, onCancel }: BookingFormProps): JSX.Element {
  const [v, setV] = useState(initial);
  const [errors, setErrors] = useState<FormErrors<BookingFormField>>({});
  const [attempt, setAttempt] = useState(0);
  const formRef = useRef<HTMLFormElement>(null);
  useFocusFirstError(formRef, attempt);

  const member = members.find((m) => m.id === v.memberId);
  const voucherAvailable = (member && voucherCredits[member.id]) || 0;

  const update = (next: BookingFormValues, changed: BookingFormField[] = []) => {
    setV(next);
    if (changed.some((k) => errors[k])) setErrors((e) => Object.fromEntries(Object.entries(e).filter(([k]) => !changed.includes(k as BookingFormField))));
  };
  const set = <K extends keyof BookingFormValues>(key: K, value: BookingFormValues[K]) =>
    update({ ...v, [key]: value }, [key as BookingFormField]);
  const priced = (next: BookingFormValues, changed: BookingFormField[]) => update(withPricing(event, next), [...changed, 'deposit', 'balance']);
  const err = (key: BookingFormField) => (errors[key] ? t(errors[key] as MessageKey) : undefined);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const found = validateBooking(v, member, voucherAvailable);
    setErrors(found);
    if (Object.keys(found).length > 0) {
      setAttempt((n) => n + 1);
      return;
    }
    onSubmit(v);
  };

  const memberOption = (m: Member) =>
    (voucherCredits[m.id] ?? 0) > 0
      ? t('events.bookingForm.memberOptionVoucher', { child: m.childName, parent: m.parentName, amount: formatCurrency(voucherCredits[m.id]) })
      : t('events.bookingForm.memberOption', { child: m.childName, parent: m.parentName });

  return (
    <form ref={formRef} onSubmit={submit} noValidate className="flex flex-col gap-6">
      <p className="break-words text-sm text-muted-foreground">
        {t('events.bookingForm.event', { name: event.name, date: formatEventDate(event.date) })}
      </p>

      <FormGroup title={t('events.bookingForm.groups.who')}>
        <Field label={t('events.bookingForm.member')} hint={v.memberId ? undefined : t('events.bookingForm.memberHint')}>
          {(c) => (
            <MemberPicker
              control={c}
              members={members}
              value={v.memberId}
              optionLabel={memberOption}
              onChange={(id) => priced(withMember(v, members.find((m) => m.id === id)), ['childName', 'parentName', 'voucher'])}
            />
          )}
        </Field>
        <Field label={t('events.bookingForm.childName')} error={err('childName')} required>
          {(c) => <input {...c} type="text" className={CONTROL_CLASS} value={v.childName} onChange={(e) => set('childName', e.target.value)} />}
        </Field>
        <Field label={t('events.bookingForm.parentName')} error={err('parentName')} required={member?.isMinor !== false}>
          {(c) => <input {...c} type="text" className={CONTROL_CLASS} value={v.parentName} onChange={(e) => set('parentName', e.target.value)} />}
        </Field>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label={t('events.bookingForm.parentEmail')}>
            {(c) => <input {...c} type="email" className={CONTROL_CLASS} value={v.parentEmail} onChange={(e) => set('parentEmail', e.target.value)} />}
          </Field>
          <Field label={t('events.bookingForm.parentPhone')}>
            {(c) => <input {...c} type="tel" className={CONTROL_CLASS} value={v.parentPhone} onChange={(e) => set('parentPhone', e.target.value)} />}
          </Field>
        </div>
        {!v.memberId && (
          <CheckField label={t('events.bookingForm.addToMembers')} checked={v.addToMembers} onChange={(x) => set('addToMembers', x)} />
        )}
      </FormGroup>

      <FormGroup title={t('events.bookingForm.groups.price')}>
        <p className="text-base text-foreground">{t('events.bookingForm.base', { amount: formatCurrency(event.memberPrice) })}</p>
        <Field label={t('events.eventForm.discountType')}>
          {(c) => (
            <select
              {...c}
              className={CONTROL_CLASS}
              value={v.discountType}
              onChange={(e) => {
                const type = e.target.value as EventDiscountType;
                priced({ ...v, discountType: type, discountValue: type === 'none' ? '0' : v.discountValue }, ['discountValue']);
              }}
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
              {(c) => (
                <input
                  {...c}
                  type="text"
                  inputMode="decimal"
                  className={CONTROL_CLASS}
                  value={v.discountValue}
                  onChange={(e) => priced({ ...v, discountValue: e.target.value }, ['discountValue'])}
                />
              )}
            </Field>
            <Field label={t('events.eventForm.discountLabel')}>
              {(c) => (
                <input {...c} type="text" list={labelsListId} className={CONTROL_CLASS} value={v.discountLabel} onChange={(e) => set('discountLabel', e.target.value)} />
              )}
            </Field>
          </div>
        )}
        {voucherAvailable > 0 && (
          <Field
            label={t('events.bookingForm.voucher')}
            hint={t('events.bookingForm.voucherHint', { amount: formatCurrency(voucherAvailable) })}
            error={err('voucher')}
          >
            {(c) => (
              <input
                {...c}
                type="text"
                inputMode="decimal"
                className={CONTROL_CLASS}
                value={v.voucher}
                onChange={(e) => priced({ ...v, voucher: e.target.value }, ['voucher'])}
              />
            )}
          </Field>
        )}
        <p className="text-base font-semibold text-foreground">
          {t('events.bookingForm.due', { amount: formatCurrency(netPrice(event, v)) })}
        </p>
      </FormGroup>

      <FormGroup title={t('events.bookingForm.groups.payment')}>
        <div className="grid grid-cols-2 gap-3">
          <div className="flex flex-col gap-1">
            <Field label={t('events.bookingForm.deposit')} error={err('deposit')}>
              {(c) => (
                <input
                  {...c}
                  type="text"
                  inputMode="decimal"
                  className={CONTROL_CLASS}
                  value={v.deposit}
                  onChange={(e) => update(withDeposit(event, v, e.target.value), ['deposit', 'balance'])}
                />
              )}
            </Field>
            <CheckField label={t('events.bookingForm.depositPaid')} checked={v.depositPaid} onChange={(x) => set('depositPaid', x)} />
          </div>
          <div className="flex flex-col gap-1">
            <Field label={t('events.bookingForm.balance')} error={err('balance')}>
              {(c) => (
                <input {...c} type="text" inputMode="decimal" className={CONTROL_CLASS} value={v.balance} onChange={(e) => set('balance', e.target.value)} />
              )}
            </Field>
            <CheckField label={t('events.bookingForm.balancePaid')} checked={v.balancePaid} onChange={(x) => set('balancePaid', x)} />
          </div>
        </div>
        <Field label={t('events.bookingForm.method')}>
          {(c) => (
            <select {...c} className={CONTROL_CLASS} value={v.method} onChange={(e) => set('method', e.target.value as PaymentMethod)}>
              {COST_METHODS.map((m) => (
                <option key={m} value={m}>
                  {t(methodLabel(m))}
                </option>
              ))}
            </select>
          )}
        </Field>
        <CheckField label={t('events.bookingForm.extraInsurance')} checked={v.extraInsurance} onChange={(x) => set('extraInsurance', x)} />
        <CheckField label={t('events.bookingForm.emailSent')} checked={v.emailSent} onChange={(x) => set('emailSent', x)} />
        {(v.depositPaid || v.balancePaid) && (
          <>
            <CheckField label={t('events.bookingForm.recordCash')} checked={v.recordCash} onChange={(x) => set('recordCash', x)} />
            {v.recordCash && (
              <Field label={t('events.bookingForm.cashDate')}>
                {(c) => <input {...c} type="date" className={CONTROL_CLASS} value={v.cashDate} onChange={(e) => set('cashDate', e.target.value)} />}
              </Field>
            )}
          </>
        )}
      </FormGroup>

      <FormGroup title={t('events.bookingForm.groups.notes')}>
        <Field label={t('events.bookingForm.notes')} hint={t('events.bookingForm.notesHint')}>
          {(c) => <textarea {...c} rows={2} className={TEXTAREA} value={v.notes} onChange={(e) => set('notes', e.target.value)} />}
        </Field>
      </FormGroup>

      <div className="flex flex-wrap justify-end gap-2">
        <Button variant="secondary" onClick={onCancel}>
          {t('common.actions.cancel')}
        </Button>
        <Button id="btn-confirm-booking" type="submit">
          {t('events.bookingForm.submit')}
        </Button>
      </div>
    </form>
  );
}
