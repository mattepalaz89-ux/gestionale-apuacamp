// Ricevute ed email › Diciture sconto (pacchetto D-6, RCF-15): aggiungi e togli subito, con «Annulla» per togliere.
import { useRef, useState, type FormEvent, type JSX } from 'react';
import { Plus, X } from 'lucide-react';
import { Button, IconButton } from '../ui/Button';
import { CONTROL_CLASS, Field } from '../ui/Field';
import { useFocusFirstError } from '../events/formParts';
import { t } from '../i18n';

export interface DiscountLabelsTabProps {
  labels: readonly string[];
  /** Restituisce false se la dicitura c'era già. */
  onAdd(label: string): boolean;
  onRemove(label: string): void;
}

export function DiscountLabelsTab({ labels, onAdd, onRemove }: DiscountLabelsTabProps): JSX.Element {
  const [value, setValue] = useState('');
  const [error, setError] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);
  const [attempt, setAttempt] = useState(0);
  useFocusFirstError(formRef, attempt);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!value.trim()) {
      setError(true);
      setAttempt((n) => n + 1);
      return;
    }
    if (onAdd(value.trim())) setValue('');
  };

  return (
    <div className="flex flex-col gap-4" data-testid="receipt-discounts">
      <p className="text-sm text-muted-foreground">{t('settings.receipts.discounts.hint')}</p>
      <form ref={formRef} onSubmit={submit} noValidate className="flex flex-wrap items-end gap-2">
        <div className="min-w-0 flex-1 basis-60">
          <Field
            id="input-discount-label"
            label={t('settings.receipts.discounts.new')}
            error={error ? t('settings.receipts.discounts.required') : undefined}
          >
            {(c) => (
              <input
                {...c}
                type="text"
                autoComplete="off"
                className={CONTROL_CLASS}
                value={value}
                onChange={(e) => {
                  setValue(e.target.value);
                  if (error) setError(false);
                }}
              />
            )}
          </Field>
        </div>
        <Button id="btn-discount-add" type="submit" variant="secondary" icon={Plus}>
          {t('settings.receipts.discounts.add')}
        </Button>
      </form>
      <div className="flex flex-col gap-2">
        <h3 id="discount-list-title" className="text-base font-semibold">
          {t('settings.receipts.discounts.list')}
        </h3>
        <ul aria-labelledby="discount-list-title" className="flex flex-wrap gap-2" data-testid="discount-list">
          {labels.map((label) => (
            <li
              key={label}
              className="inline-flex items-center gap-1 rounded-control border border-border bg-surface-muted pl-3 text-sm"
            >
              <span>{label}</span>
              <IconButton
                icon={X}
                variant="ghost"
                label={t('settings.receipts.discounts.remove', { label })}
                onClick={() => onRemove(label)}
              />
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
