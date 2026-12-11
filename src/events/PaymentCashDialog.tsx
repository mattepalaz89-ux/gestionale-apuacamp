// Caparra o saldo appena segnati pagati: registrarli anche in cassa? (redesign 2b-1f, EVE-24)
import { useId, useRef, type JSX } from 'react';
import { Button } from '../ui/Button';
import { CONTROL_CLASS, Field } from '../ui/Field';
import { useModalDialog } from '../ui/useModalDialog';
import { formatCurrency, t } from '../i18n';
import type { PaymentMethod } from '../types';
import type { PaymentCashPrompt } from './paymentCash';
import { COST_METHODS, methodLabel } from './reportForms';

export interface PaymentCashDialogProps {
  prompt: PaymentCashPrompt | null;
  eventName: string;
  onChange(p: PaymentCashPrompt): void;
  onRecord(): void;
  onSkip(): void;
}

/** Il focus parte da "Solo segna pagato": un Invio di troppo non registra un movimento. */
export function PaymentCashDialog({ prompt, eventName, onChange, onRecord, onSkip }: PaymentCashDialogProps): JSX.Element {
  const titleId = useId();
  const descriptionId = useId();
  const skipRef = useRef<HTMLButtonElement | null>(null);
  const dialogRef = useModalDialog(prompt !== null, onSkip, skipRef);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      aria-describedby={descriptionId}
      className="m-auto w-full max-w-md rounded-card bg-surface p-6 text-foreground backdrop:bg-foreground/40"
    >
      {prompt && (
        <>
          <h2 id={titleId} className="text-lg font-semibold">
            {t(prompt.kind === 'deposit' ? 'events.cashPrompt.titleDeposit' : 'events.cashPrompt.titleBalance')}
          </h2>
          <p id={descriptionId} className="mt-2 break-words text-base text-muted-foreground">
            {t('events.cashPrompt.description', { name: prompt.booking.childName, amount: formatCurrency(prompt.amount), event: eventName })}
          </p>
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <Field label={t('events.cashPrompt.date')}>
              {(c) => (
                <input {...c} type="date" className={CONTROL_CLASS} value={prompt.date} onChange={(e) => onChange({ ...prompt, date: e.target.value })} />
              )}
            </Field>
            <Field label={t('events.cashPrompt.method')}>
              {(c) => (
                <select
                  {...c}
                  className={CONTROL_CLASS}
                  value={prompt.method}
                  onChange={(e) => onChange({ ...prompt, method: e.target.value as PaymentMethod })}
                >
                  {COST_METHODS.map((m) => (
                    <option key={m} value={m}>
                      {t(methodLabel(m))}
                    </option>
                  ))}
                </select>
              )}
            </Field>
          </div>
          <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button ref={skipRef} variant="secondary" onClick={onSkip}>
              {t('events.cashPrompt.skip')}
            </Button>
            <Button onClick={onRecord}>{t('events.cashPrompt.record')}</Button>
          </div>
        </>
      )}
    </dialog>
  );
}
