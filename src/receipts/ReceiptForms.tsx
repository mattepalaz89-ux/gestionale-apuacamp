// Finestre di Ricevute (redesign 2b-7): annullamento con motivo (RCF-07), nuova ricevuta, numerazione e regole 730 (RCF-04).
import { useRef, useState, type FormEvent, type JSX } from 'react';
import { Button } from '../ui/Button';
import { CONTROL_CLASS, Field } from '../ui/Field';
import { formatCurrency, t } from '../i18n';
import type { CashTransaction, IssuedReceipt, Member } from '../types';
import { MemberPicker } from '../members/MemberPicker';
import { formatEventDate } from '../events/format';
import { useFocusFirstError } from '../events/formParts';
import { formatReceiptNumber } from '../utils/receipts';
import { incomeWithoutReceipt, numberingRulesFromForm, type NumberingRulesForm } from './receiptsRegistry';

const SELECTED = 'border-primary bg-primary-soft';

function Actions({
  submitId,
  submitLabel,
  onCancel,
  danger,
}: {
  submitId: string;
  submitLabel: string;
  onCancel(): void;
  danger?: boolean;
}) {
  return (
    <div className="flex flex-wrap justify-end gap-2">
      <Button variant="secondary" onClick={onCancel}>
        {t('common.actions.close')}
      </Button>
      <Button id={submitId} type="submit" variant={danger ? 'danger' : 'primary'}>
        {submitLabel}
      </Button>
    </div>
  );
}

export function CancelReceiptForm({
  receipt,
  onSubmit,
  onCancel,
}: {
  receipt: IssuedReceipt;
  onSubmit(reason: string): void;
  onCancel(): void;
}): JSX.Element {
  const [reason, setReason] = useState('');
  const [error, setError] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);
  const [attempt, setAttempt] = useState(0);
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
      <p className="text-sm text-muted-foreground">{t('receipts.cancel.hint')}</p>
      <Field label={t('receipts.cancel.reason')} error={error ? t('receipts.cancel.reasonError') : undefined} required>
        {(c) => (
          <input
            {...c}
            id="input-receipt-cancel-reason"
            type="text"
            className={CONTROL_CLASS}
            placeholder={t('receipts.cancel.reasonPlaceholder')}
            value={reason}
            onChange={(e) => {
              setReason(e.target.value);
              if (e.target.value.trim()) setError(false);
            }}
          />
        )}
      </Field>
      <p className="text-sm">
        {receipt.payerName} · {formatCurrency(receipt.amount)}
      </p>
      <Actions
        submitId="btn-receipt-cancel-confirm"
        submitLabel={t('receipts.cancel.submit')}
        onCancel={onCancel}
        danger
      />
    </form>
  );
}

export type NewReceiptChoice = { kind: 'member'; member: Member } | { kind: 'income'; transaction: CashTransaction };

export function NewReceiptForm({
  members,
  transactions,
  receipts,
  onSubmit,
  onCancel,
}: {
  members: Member[];
  transactions: CashTransaction[];
  receipts: IssuedReceipt[];
  onSubmit(choice: NewReceiptChoice): void;
  onCancel(): void;
}): JSX.Element {
  const [kind, setKind] = useState<'member' | 'income'>('member');
  const [memberId, setMemberId] = useState('');
  const [txId, setTxId] = useState('');
  const [query, setQuery] = useState('');
  const [error, setError] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);
  const [attempt, setAttempt] = useState(0);
  useFocusFirstError(formRef, attempt);
  const incomes = incomeWithoutReceipt(transactions, receipts, query);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const member = members.find((m) => m.id === memberId);
    const tx = transactions.find((x) => x.id === txId);
    if (kind === 'member' && member) return onSubmit({ kind, member });
    if (kind === 'income' && tx) return onSubmit({ kind, transaction: tx });
    setError(true);
    setAttempt((n) => n + 1);
  };

  return (
    <form ref={formRef} onSubmit={submit} noValidate className="flex flex-col gap-6">
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-sm font-medium">{t('receipts.new.kind')}</legend>
        <div className="flex flex-wrap gap-2">
          {(['member', 'income'] as const).map((k) => (
            <label
              key={k}
              className={`flex min-h-11 cursor-pointer items-center gap-2 rounded-control border px-3 ${kind === k ? SELECTED : 'border-border'}`}
            >
              <input
                type="radio"
                className="size-5 shrink-0 accent-primary"
                name="receipt-kind"
                value={k}
                checked={kind === k}
                onChange={() => {
                  setKind(k);
                  setError(false);
                }}
              />
              {t(k === 'member' ? 'receipts.new.member' : 'receipts.new.income')}
            </label>
          ))}
        </div>
      </fieldset>

      {kind === 'member' ? (
        <Field
          label={t('receipts.new.member')}
          hint={memberId ? undefined : t('receipts.new.memberHint')}
          error={error ? t('receipts.new.chooseMember') : undefined}
          required
        >
          {(c) => (
            <MemberPicker
              control={c}
              members={members}
              value={memberId}
              optionLabel={(m) => t('events.bookingForm.memberOption', { child: m.childName, parent: m.parentName })}
              onChange={(id) => {
                setMemberId(id);
                if (id) setError(false);
              }}
            />
          )}
        </Field>
      ) : (
        <div className="flex flex-col gap-3">
          <Field label={t('receipts.new.incomeSearch')}>
            {(c) => (
              <input
                {...c}
                type="search"
                autoComplete="off"
                className={CONTROL_CLASS}
                placeholder={t('receipts.new.incomePlaceholder')}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            )}
          </Field>
          <fieldset className="flex flex-col gap-2" aria-invalid={error || undefined}>
            <legend className="mb-2 text-sm font-medium">{t('receipts.new.incomeList')}</legend>
            {error && <p className="text-sm text-danger">{t('receipts.new.chooseIncome')}</p>}
            {incomes.length === 0 ? (
              <p className="text-sm text-muted-foreground">{t('receipts.new.incomeEmpty')}</p>
            ) : (
              incomes.map((tx) => (
                <label
                  key={tx.id}
                  className={`flex min-h-11 cursor-pointer items-start gap-3 rounded-control border p-3 ${txId === tx.id ? SELECTED : 'border-border'}`}
                >
                  <input
                    type="radio"
                    name="receipt-income"
                    value={tx.id}
                    className="mt-1 size-5 shrink-0 accent-primary"
                    checked={txId === tx.id}
                    onChange={() => {
                      setTxId(tx.id);
                      setError(false);
                    }}
                  />
                  <span className="flex min-w-0 flex-1 flex-col gap-1">
                    <span className="break-words font-medium">{tx.description}</span>
                    <span className="text-sm text-muted-foreground tabular-nums">
                      {[formatEventDate(tx.date), tx.relatedMemberName].filter(Boolean).join(' · ')}
                    </span>
                  </span>
                  <span className="font-semibold tabular-nums">{formatCurrency(Number(tx.income) || 0)}</span>
                </label>
              ))
            )}
          </fieldset>
        </div>
      )}
      <Actions submitId="btn-receipt-new-open" submitLabel={t('receipts.new.submit')} onCancel={onCancel} />
    </form>
  );
}

export function NumberingRulesForm({
  initial,
  year,
  onSubmit,
  onCancel,
}: {
  initial: NumberingRulesForm;
  year: number;
  onSubmit(v: ReturnType<typeof numberingRulesFromForm>): void;
  onCancel(): void;
}): JSX.Element {
  const [v, setV] = useState(initial);
  const [shownErrors, setShownErrors] = useState<ReturnType<typeof numberingRulesFromForm>['errors']>({});
  const formRef = useRef<HTMLFormElement>(null);
  const [attempt, setAttempt] = useState(0);
  useFocusFirstError(formRef, attempt);
  const set = (key: keyof NumberingRulesForm, value: string) => setV((prev) => ({ ...prev, [key]: value }));
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const result = numberingRulesFromForm(v);
    setShownErrors(result.errors);
    if (Object.keys(result.errors).length > 0) {
      setAttempt((n) => n + 1);
      return;
    }
    onSubmit(result);
  };
  const example = formatReceiptNumber(1, year, v.format.trim() || undefined);
  return (
    <form ref={formRef} onSubmit={submit} noValidate className="flex flex-col gap-6">
      <Field
        label={t('receipts.rules.format')}
        hint={t('receipts.rules.formatHint', { example })}
        error={shownErrors.format ? t(shownErrors.format) : undefined}
      >
        {(c) => (
          <input
            {...c}
            id="input-receipts-format"
            type="text"
            className={CONTROL_CLASS}
            value={v.format}
            onChange={(e) => set('format', e.target.value)}
          />
        )}
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t('receipts.rules.minAge')} error={shownErrors.ages ? t(shownErrors.ages) : undefined}>
          {(c) => (
            <input
              {...c}
              type="number"
              inputMode="numeric"
              min={0}
              className={CONTROL_CLASS}
              value={v.minAge}
              onChange={(e) => set('minAge', e.target.value)}
            />
          )}
        </Field>
        <Field label={t('receipts.rules.maxAge')}>
          {(c) => (
            <input
              {...c}
              type="number"
              inputMode="numeric"
              min={1}
              className={CONTROL_CLASS}
              value={v.maxAge}
              onChange={(e) => set('maxAge', e.target.value)}
            />
          )}
        </Field>
      </div>
      <Field label={t('receipts.rules.maxAmount')}>
        {(c) => (
          <input
            {...c}
            type="number"
            inputMode="decimal"
            min={0}
            step={10}
            className={CONTROL_CLASS}
            value={v.maxAmount}
            onChange={(e) => set('maxAmount', e.target.value)}
          />
        )}
      </Field>
      <p className="text-sm text-muted-foreground">{t('receipts.rules.note')}</p>
      <Actions submitId="btn-receipts-rules-save" submitLabel={t('receipts.rules.submit')} onCancel={onCancel} />
    </form>
  );
}
