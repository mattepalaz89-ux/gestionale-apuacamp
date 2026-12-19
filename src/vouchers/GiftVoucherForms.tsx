// Pacchetto E-2: pannelli dei buoni regalo — nuovo buono, uso a mano, collegamento a un socio, annullamento.
import { useRef, useState, type FormEvent, type JSX } from 'react';
import type { Member, PaymentMethod } from '../types';
import { formatCurrency, t, type MessageKey } from '../i18n';
import { Button } from '../ui/Button';
import { CONTROL_CLASS, Field } from '../ui/Field';
import { FormGroup, useFocusFirstError } from '../events/formParts';
import type { FormErrors } from '../events/reportForms';
import { MemberPicker } from '../members/MemberPicker';
import { PAYMENT_METHODS } from '../receipts/paperReceipts';
import {
  newVoucherUseForm,
  validateVoucherForm,
  validateVoucherUseForm,
  type VoucherFormField,
  type VoucherFormValues,
  type VoucherUseFormValues,
} from './voucherForms';

const TEXTAREA = `${CONTROL_CLASS} py-2`;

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

const memberOption = (m: Member) =>
  m.parentName && m.parentName !== m.childName
    ? t('vouchers.form.memberOption', { child: m.childName, parent: m.parentName })
    : m.childName;

/** Socio scelto dall'elenco, oppure il nome scritto a mano (chi non è socio). */
function PersonFields(p: {
  idPrefix: string;
  memberLabel: MessageKey;
  nameLabel: MessageKey;
  nameHint?: MessageKey;
  members: Member[];
  memberId: string;
  name: string;
  error?: string;
  onMember(id: string): void;
  onName(name: string): void;
}) {
  return (
    <>
      <Field
        id={`${p.idPrefix}-member`}
        label={t(p.memberLabel)}
        hint={t('vouchers.form.memberHint')}
        error={p.memberId ? undefined : p.error}
      >
        {(c) => (
          <MemberPicker
            control={c}
            members={p.members}
            value={p.memberId}
            onChange={p.onMember}
            optionLabel={memberOption}
          />
        )}
      </Field>
      {!p.memberId && (
        <Field id={`${p.idPrefix}-name`} label={t(p.nameLabel)} hint={p.nameHint ? t(p.nameHint) : undefined}>
          {(c) => (
            <input
              {...c}
              type="text"
              autoComplete="off"
              className={CONTROL_CLASS}
              value={p.name}
              onChange={(e) => p.onName(e.target.value)}
            />
          )}
        </Field>
      )}
    </>
  );
}

export interface NewGiftVoucherFormProps {
  members: Member[];
  initial: VoucherFormValues;
  onSubmit(v: VoucherFormValues): void;
  onCancel(): void;
}

export function NewGiftVoucherForm({ members, initial, onSubmit, onCancel }: NewGiftVoucherFormProps): JSX.Element {
  const [v, setV] = useState(initial);
  const [errors, setErrors] = useState<FormErrors<VoucherFormField>>({});
  const [attempt, setAttempt] = useState(0);
  const formRef = useRef<HTMLFormElement>(null);
  useFocusFirstError(formRef, attempt);

  const set = <K extends keyof VoucherFormValues>(key: K, value: VoucherFormValues[K], field?: VoucherFormField) => {
    setV((prev) => ({ ...prev, [key]: value }));
    if (field && errors[field]) setErrors(({ [field]: _gone, ...rest }) => rest);
  };
  const err = (key: VoucherFormField) => (errors[key] ? t(errors[key] as MessageKey) : undefined);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const found = validateVoucherForm(v);
    setErrors(found);
    if (Object.keys(found).length > 0) {
      setAttempt((n) => n + 1);
      return;
    }
    onSubmit(v);
  };

  return (
    <form ref={formRef} onSubmit={submit} noValidate className="flex flex-col gap-6">
      <FormGroup title={t('vouchers.form.buyer')}>
        <PersonFields
          idPrefix="input-voucher-buyer"
          memberLabel="vouchers.form.buyer"
          nameLabel="vouchers.form.buyerName"
          members={members}
          memberId={v.buyerMemberId}
          name={v.buyerName}
          error={err('buyer')}
          onMember={(id) => set('buyerMemberId', id, 'buyer')}
          onName={(name) => set('buyerName', name, 'buyer')}
        />
      </FormGroup>

      <FormGroup title={t('vouchers.form.beneficiary')}>
        <PersonFields
          idPrefix="input-voucher-beneficiary"
          memberLabel="vouchers.form.beneficiary"
          nameLabel="vouchers.form.beneficiaryName"
          nameHint="vouchers.form.beneficiaryHint"
          members={members}
          memberId={v.beneficiaryMemberId}
          name={v.beneficiaryName}
          error={err('beneficiary')}
          onMember={(id) => set('beneficiaryMemberId', id, 'beneficiary')}
          onName={(name) => set('beneficiaryName', name, 'beneficiary')}
        />
      </FormGroup>

      <FormGroup title={t('vouchers.form.amount')}>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field id="input-voucher-amount" label={t('vouchers.form.amount')} error={err('amount')}>
            {(c) => (
              <input
                {...c}
                type="text"
                inputMode="decimal"
                className={CONTROL_CLASS}
                value={v.amount}
                onChange={(e) => set('amount', e.target.value, 'amount')}
              />
            )}
          </Field>
          <Field id="input-voucher-method" label={t('vouchers.form.method')}>
            {(c) => (
              <select
                {...c}
                className={CONTROL_CLASS}
                value={v.paymentMethod}
                onChange={(e) => set('paymentMethod', e.target.value as PaymentMethod)}
              >
                {PAYMENT_METHODS.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            )}
          </Field>
          <Field id="input-voucher-date" label={t('vouchers.form.date')} error={err('issueDate')}>
            {(c) => (
              <input
                {...c}
                type="date"
                className={CONTROL_CLASS}
                value={v.issueDate}
                onChange={(e) => set('issueDate', e.target.value, 'issueDate')}
              />
            )}
          </Field>
          <Field id="input-voucher-expiry" label={t('vouchers.form.expiry')} error={err('expiryDate')}>
            {(c) => (
              <input
                {...c}
                type="date"
                className={CONTROL_CLASS}
                value={v.expiryDate}
                onChange={(e) => set('expiryDate', e.target.value, 'expiryDate')}
              />
            )}
          </Field>
        </div>
        <Field id="input-voucher-notes" label={t('vouchers.form.notes')}>
          {(c) => (
            <textarea
              {...c}
              rows={2}
              className={TEXTAREA}
              value={v.notes}
              onChange={(e) => set('notes', e.target.value)}
            />
          )}
        </Field>
      </FormGroup>

      <p className="text-sm text-muted-foreground">{t('vouchers.form.receiptHint')}</p>
      <Actions submitId="btn-voucher-submit" submitLabel={t('vouchers.form.submit')} onCancel={onCancel} />
    </form>
  );
}

export interface UseVoucherFormProps {
  remaining: number;
  today: string;
  onSubmit(v: VoucherUseFormValues): void;
  onCancel(): void;
}

export function UseVoucherForm({ remaining, today, onSubmit, onCancel }: UseVoucherFormProps): JSX.Element {
  const [v, setV] = useState(() => newVoucherUseForm(today));
  const [errors, setErrors] = useState<FormErrors<keyof VoucherUseFormValues>>({});
  const [attempt, setAttempt] = useState(0);
  const formRef = useRef<HTMLFormElement>(null);
  useFocusFirstError(formRef, attempt);
  const set = (key: keyof VoucherUseFormValues, value: string) => {
    setV((prev) => ({ ...prev, [key]: value }));
    if (errors[key]) setErrors(({ [key]: _gone, ...rest }) => rest);
  };
  const err = (key: keyof VoucherUseFormValues) => (errors[key] ? t(errors[key] as MessageKey) : undefined);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const found = validateVoucherUseForm(v, remaining);
    setErrors(found);
    if (Object.keys(found).length > 0) {
      setAttempt((n) => n + 1);
      return;
    }
    onSubmit(v);
  };
  return (
    <form ref={formRef} onSubmit={submit} noValidate className="flex flex-col gap-6">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field
          id="input-voucher-use-amount"
          label={t('vouchers.useForm.amount')}
          hint={t('vouchers.useForm.amountHint', { amount: formatCurrency(remaining) })}
          error={err('amount')}
        >
          {(c) => (
            <input
              {...c}
              type="text"
              inputMode="decimal"
              className={CONTROL_CLASS}
              value={v.amount}
              onChange={(e) => set('amount', e.target.value)}
            />
          )}
        </Field>
        <Field id="input-voucher-use-date" label={t('vouchers.useForm.date')} error={err('date')}>
          {(c) => (
            <input
              {...c}
              type="date"
              className={CONTROL_CLASS}
              value={v.date}
              onChange={(e) => set('date', e.target.value)}
            />
          )}
        </Field>
      </div>
      <Field
        id="input-voucher-use-description"
        label={t('vouchers.useForm.description')}
        hint={t('vouchers.useForm.descriptionHint')}
        error={err('description')}
      >
        {(c) => (
          <input
            {...c}
            type="text"
            className={CONTROL_CLASS}
            value={v.description}
            onChange={(e) => set('description', e.target.value)}
          />
        )}
      </Field>
      <Actions submitId="btn-voucher-use-submit" submitLabel={t('vouchers.useForm.submit')} onCancel={onCancel} />
    </form>
  );
}

export function LinkVoucherForm({
  members,
  onSubmit,
  onCancel,
}: {
  members: Member[];
  onSubmit(memberId: string): void;
  onCancel(): void;
}): JSX.Element {
  const [memberId, setMemberId] = useState('');
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const formRef = useRef<HTMLFormElement>(null);
  useFocusFirstError(formRef, attempt);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!memberId) {
      setError(true);
      setAttempt((n) => n + 1);
      return;
    }
    onSubmit(memberId);
  };
  return (
    <form ref={formRef} onSubmit={submit} noValidate className="flex flex-col gap-6">
      <Field
        id="input-voucher-link-member"
        label={t('vouchers.linkForm.member')}
        hint={t('vouchers.form.memberHint')}
        error={error ? t('vouchers.linkForm.error') : undefined}
      >
        {(c) => (
          <MemberPicker
            control={c}
            members={members}
            value={memberId}
            onChange={(id) => {
              setMemberId(id);
              setError(false);
            }}
            optionLabel={memberOption}
          />
        )}
      </Field>
      <Actions submitId="btn-voucher-link-submit" submitLabel={t('vouchers.linkForm.submit')} onCancel={onCancel} />
    </form>
  );
}

export function CancelVoucherForm({
  onSubmit,
  onCancel,
}: {
  onSubmit(reason: string): void;
  onCancel(): void;
}): JSX.Element {
  const [reason, setReason] = useState('');
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const formRef = useRef<HTMLFormElement>(null);
  useFocusFirstError(formRef, attempt);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!reason.trim()) {
      setError(true);
      setAttempt((n) => n + 1);
      return;
    }
    onSubmit(reason.trim());
  };
  return (
    <form ref={formRef} onSubmit={submit} noValidate className="flex flex-col gap-6">
      <p className="text-sm text-muted-foreground">{t('vouchers.cancelForm.intro')}</p>
      <Field
        id="input-voucher-cancel-reason"
        label={t('vouchers.cancelForm.reason')}
        error={error ? t('vouchers.cancelForm.error') : undefined}
      >
        {(c) => (
          <input
            {...c}
            type="text"
            className={CONTROL_CLASS}
            value={reason}
            onChange={(e) => {
              setReason(e.target.value);
              setError(false);
            }}
          />
        )}
      </Field>
      <Actions submitId="btn-voucher-cancel-submit" submitLabel={t('vouchers.cancelForm.submit')} onCancel={onCancel} />
    </form>
  );
}
