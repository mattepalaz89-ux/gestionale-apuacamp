// Costi dell'evento (redesign 2b-1d): aggiungi un costo, collega una spesa già in cassa, lista.
import { useState, type FormEvent, type JSX } from 'react';
import { Link2, Plus, Trash2, Unlink } from 'lucide-react';
import { Button, IconButton } from '../ui/Button';
import { CONTROL_CLASS, Field } from '../ui/Field';
import { formatCurrency, t } from '../i18n';
import type { CashCategory, CashTransaction, PaymentMethod } from '../types';
import { formatEventDate } from './format';
import { COST_CATEGORIES, COST_METHODS, methodLabel, validateCost, type CostInput, type FormErrors } from './reportForms';

export interface EventCostsProps {
  total: number;
  costs: CashTransaction[];
  unlinkedExpenses: CashTransaction[];
  canLink: boolean;
  today: string;
  onAddCost(v: CostInput): void;
  onLinkCost(txId: string): void;
  onRemoveTransaction(txId: string, mode: 'unlink' | 'delete'): void;
}

export const categoryLabel = (c: string): string => {
  const known = COST_CATEGORIES.find((x) => x.value === c);
  return known ? t(known.label) : c;
};

export function EventCosts(p: EventCostsProps): JSX.Element {
  const empty: CostInput = { description: '', amount: '', category: 'Evento', method: 'Bonifico', date: p.today };
  const [form, setForm] = useState<CostInput>(empty);
  const [errors, setErrors] = useState<FormErrors<'description' | 'amount'>>({});
  const [toLink, setToLink] = useState('');

  const set = <K extends keyof CostInput>(key: K, value: CostInput[K]) => {
    setForm((f) => ({ ...f, [key]: value }));
    if (key in errors) setErrors((e) => ({ ...e, [key]: undefined }));
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const found = validateCost(form);
    setErrors(found);
    if (Object.keys(found).length > 0) return;
    p.onAddCost(form);
    setForm((f) => ({ ...f, description: '', amount: '' }));
  };

  return (
    <section className="flex min-w-0 flex-col gap-4">
      <div className="flex items-baseline justify-between gap-2">
        <h4 className="text-base font-semibold text-foreground">{t('events.report.costs.title')}</h4>
        <span className="font-semibold text-foreground tabular-nums">{formatCurrency(p.total)}</span>
      </div>

      <form onSubmit={submit} noValidate className="flex flex-col gap-3 rounded-control border border-border p-3">
        <p className="text-sm font-semibold text-foreground">{t('events.report.costs.add')}</p>
        <Field id="input-event-cost-description" label={t('events.report.costs.description')} error={errors.description && t(errors.description)}>
          {(c) => <input {...c} type="text" className={CONTROL_CLASS} value={form.description} onChange={(e) => set('description', e.target.value)} />}
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field id="input-event-cost-amount" label={t('events.report.costs.amount')} error={errors.amount && t(errors.amount)}>
            {(c) => (
              <input {...c} type="text" inputMode="decimal" className={CONTROL_CLASS} value={form.amount} onChange={(e) => set('amount', e.target.value)} />
            )}
          </Field>
          <Field label={t('events.report.costs.date')}>
            {(c) => <input {...c} type="date" className={CONTROL_CLASS} value={form.date} onChange={(e) => set('date', e.target.value)} />}
          </Field>
          <Field label={t('events.report.costs.category')}>
            {(c) => (
              <select {...c} className={CONTROL_CLASS} value={form.category} onChange={(e) => set('category', e.target.value as CashCategory)}>
                {COST_CATEGORIES.map((o) => (
                  <option key={o.value} value={o.value}>
                    {t(o.label)}
                  </option>
                ))}
              </select>
            )}
          </Field>
          <Field label={t('events.report.costs.method')}>
            {(c) => (
              <select {...c} className={CONTROL_CLASS} value={form.method} onChange={(e) => set('method', e.target.value as PaymentMethod)}>
                {COST_METHODS.map((m) => (
                  <option key={m} value={m}>
                    {t(methodLabel(m))}
                  </option>
                ))}
              </select>
            )}
          </Field>
        </div>
        <Button id="btn-add-event-cost" type="submit" variant="secondary" icon={Plus}>
          {t('events.report.costs.submit')}
        </Button>
      </form>

      {p.canLink && p.unlinkedExpenses.length > 0 && (
        <div className="flex flex-col gap-2">
          <Field id="select-link-existing-cash-expense" label={t('events.report.costs.link')}>
            {(c) => (
              <select {...c} className={CONTROL_CLASS} value={toLink} onChange={(e) => setToLink(e.target.value)}>
                <option value="">{t('events.report.costs.linkPlaceholder')}</option>
                {p.unlinkedExpenses.map((tx) => (
                  <option key={tx.id} value={tx.id}>
                    {`${formatEventDate(tx.date)} · ${tx.description} (${formatCurrency(tx.expense || 0)})`}
                  </option>
                ))}
              </select>
            )}
          </Field>
          <Button
            id="btn-link-existing-cash-expense"
            variant="secondary"
            icon={Link2}
            disabled={!toLink}
            onClick={() => {
              p.onLinkCost(toLink);
              setToLink('');
            }}
          >
            {t('events.report.costs.linkSubmit')}
          </Button>
        </div>
      )}

      {p.costs.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t('events.report.costs.empty')}</p>
      ) : (
        <ul className="flex flex-col divide-y divide-border">
          {p.costs.map((tx) => (
            <li key={tx.id} className="flex items-start justify-between gap-2 py-2">
              <div className="min-w-0">
                <p className="break-words font-medium text-foreground">{tx.description}</p>
                <p className="text-sm text-muted-foreground">
                  {formatEventDate(tx.date)} · {categoryLabel(tx.category)} · {tx.method}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-1">
                <span className="font-semibold text-foreground tabular-nums">{formatCurrency(tx.expense || 0)}</span>
                {p.canLink && (
                  <IconButton
                    icon={Unlink}
                    label={t('events.report.costs.unlink', { name: tx.description })}
                    onClick={() => p.onRemoveTransaction(tx.id, 'unlink')}
                  />
                )}
                <IconButton
                  icon={Trash2}
                  label={t('events.report.costs.remove', { name: tx.description })}
                  onClick={() => p.onRemoveTransaction(tx.id, 'delete')}
                />
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
