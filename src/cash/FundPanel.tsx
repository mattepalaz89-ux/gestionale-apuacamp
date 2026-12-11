// Pannello "Fondo iniziale e conti" (redesign 2b-2b, CAS-15): al posto della finestra "Fondo Cassa Iniziale & Conti".
import { useEffect, useRef, useState, type FormEvent, type JSX } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { Button, IconButton } from '../ui/Button';
import { CONTROL_CLASS, Field } from '../ui/Field';
import { SidePanel } from '../ui/SidePanel';
import { formatCurrency, t, type MessageKey } from '../i18n';
import { useFocusFirstError } from '../events/formParts';
import type { FormErrors } from '../events/reportForms';
import {
  fundFormTotal,
  validateFund,
  withMainZero,
  withPreviousYear,
  type FundFormValues,
  type PreviousYearClosing,
} from './fundForm';

export interface FundPanelProps {
  open: boolean;
  year: number;
  /** Valori di partenza; per ripartire da capo si cambia la `key` del pannello. */
  initial: FundFormValues;
  /** Saldi finali dell'anno prima, se c'è il suo archivio. */
  closing: PreviousYearClosing | null;
  /** Conti con dei movimenti: togliendoli, i movimenti passano alla banca. */
  accountsInUse: ReadonlySet<string>;
  newAccountId: () => string;
  onSubmit(v: FundFormValues): void;
  onClose(): void;
}

type MainField = 'bank' | 'paypal' | 'cash';
const MAIN: { field: MainField; label: MessageKey }[] = [
  { field: 'bank', label: 'cash.fund.bank' },
  { field: 'paypal', label: 'cash.fund.paypal' },
  { field: 'cash', label: 'cash.fund.cash' },
];

export function FundPanel(props: FundPanelProps): JSX.Element {
  const { open, year, initial, closing, accountsInUse, newAccountId, onSubmit, onClose } = props;
  const [v, setV] = useState(initial);
  const [errors, setErrors] = useState<FormErrors<string>>({});
  const [attempt, setAttempt] = useState(0);
  const [focusAccount, setFocusAccount] = useState<string | null>(null);
  const formRef = useRef<HTMLFormElement>(null);
  useFocusFirstError(formRef, attempt);

  // "Aggiungi un conto" porta il cursore sul nome della riga nuova.
  useEffect(() => {
    if (focusAccount) document.getElementById(`fund-account-name-${focusAccount}`)?.focus();
  }, [focusAccount]);

  const update = (next: FundFormValues, key?: string) => {
    setV(next);
    if (key && errors[key]) setErrors((e) => ({ ...e, [key]: undefined }));
  };
  const err = (key: string) => (errors[key] ? t(errors[key] as MessageKey) : undefined);
  const setAccount = (id: string, patch: Partial<FundFormValues['accounts'][number]>, key: string) =>
    update({ ...v, accounts: v.accounts.map((a) => (a.id === id ? { ...a, ...patch } : a)) }, key);

  const removedWithMovements = initial.accounts.filter(
    (a) => accountsInUse.has(a.id) && !v.accounts.some((b) => b.id === a.id),
  );

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const found = validateFund(v);
    setErrors(found);
    if (Object.values(found).some(Boolean)) {
      setAttempt((n) => n + 1);
      return;
    }
    onSubmit(v);
  };

  return (
    <SidePanel open={open} title={t('cash.fund.title', { year })} onClose={onClose}>
      {open && (
        <form ref={formRef} onSubmit={submit} noValidate className="flex flex-col gap-4">
          <p className="text-sm text-muted-foreground">{t('cash.fund.intro')}</p>

          {MAIN.map(({ field, label }) => (
            <Field
              key={field}
              id={`fund-${field}`}
              label={t(label)}
              hint={field === 'bank' ? t('cash.fund.amountHint') : undefined}
              error={err(field)}
            >
              {(c) => (
                <input
                  {...c}
                  type="text"
                  inputMode="decimal"
                  autoComplete="off"
                  className={CONTROL_CLASS}
                  value={v[field]}
                  onChange={(e) => update({ ...v, [field]: e.target.value }, field)}
                />
              )}
            </Field>
          ))}

          <div className="flex flex-col items-start gap-2">
            {closing && (
              <Button
                id="btn-use-previous-year-closing"
                variant="secondary"
                onClick={() => update(withPreviousYear(v, closing))}
              >
                {t('cash.fund.previousYear', { year: closing.year, amount: formatCurrency(closing.total) })}
              </Button>
            )}
            <Button variant="ghost" onClick={() => update(withMainZero(v))}>
              {t('cash.fund.mainZero')}
            </Button>
          </div>

          <div className="border-t border-border pt-4">
            <fieldset className="flex min-w-0 flex-col gap-3">
              <legend className="text-base font-semibold text-foreground">{t('cash.fund.otherAccounts')}</legend>
              <p className="text-sm text-muted-foreground">{t('cash.fund.otherAccountsHint')}</p>
              {v.accounts.map((a) => (
                <div key={a.id} className="flex min-w-0 flex-col gap-2 rounded-card border border-border p-3">
                  <Field
                    id={`fund-account-name-${a.id}`}
                    label={t('cash.fund.accountName')}
                    error={err(`name:${a.id}`)}
                  >
                    {(c) => (
                      <input
                        {...c}
                        type="text"
                        autoComplete="off"
                        className={CONTROL_CLASS}
                        value={a.name}
                        onChange={(e) => setAccount(a.id, { name: e.target.value }, `name:${a.id}`)}
                      />
                    )}
                  </Field>
                  <div className="flex items-end gap-2">
                    <div className="min-w-0 flex-1">
                      <Field
                        id={`fund-account-balance-${a.id}`}
                        label={t('cash.fund.accountBalance')}
                        error={err(`balance:${a.id}`)}
                      >
                        {(c) => (
                          <input
                            {...c}
                            type="text"
                            inputMode="decimal"
                            autoComplete="off"
                            className={CONTROL_CLASS}
                            value={a.balance}
                            onChange={(e) => setAccount(a.id, { balance: e.target.value }, `balance:${a.id}`)}
                          />
                        )}
                      </Field>
                    </div>
                    <IconButton
                      icon={Trash2}
                      label={
                        a.name.trim()
                          ? t('cash.fund.removeAccount', { name: a.name.trim() })
                          : t('cash.fund.removeAccountUnnamed')
                      }
                      onClick={() => update({ ...v, accounts: v.accounts.filter((b) => b.id !== a.id) })}
                    />
                  </div>
                </div>
              ))}
              {removedWithMovements.map((a) => (
                <p key={a.id} role="status" className="rounded-card bg-info-soft px-3 py-2 text-sm text-foreground">
                  {t('cash.fund.movedToBank', { name: a.name })}
                </p>
              ))}
              <Button
                variant="secondary"
                icon={Plus}
                className="self-start"
                onClick={() => {
                  const id = newAccountId();
                  update({ ...v, accounts: [...v.accounts, { id, name: '', balance: '0' }] });
                  setFocusAccount(id);
                }}
              >
                {t('cash.fund.addAccount')}
              </Button>
            </fieldset>
          </div>

          <p className="border-t border-border pt-4 text-base font-semibold text-foreground tabular-nums">
            {t('cash.fund.total', { amount: formatCurrency(fundFormTotal(v)) })}
          </p>

          <div className="flex flex-wrap justify-end gap-2 border-t border-border pt-4">
            <Button variant="secondary" onClick={onClose}>
              {t('common.actions.cancel')}
            </Button>
            <Button type="submit">{t('cash.fund.save')}</Button>
          </div>
        </form>
      )}
    </SidePanel>
  );
}
