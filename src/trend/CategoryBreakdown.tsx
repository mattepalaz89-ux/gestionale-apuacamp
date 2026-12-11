// "Per categoria" della pagina Andamento (redesign 2b-3): le prime categorie di uscite o entrate.
import { useState, type JSX } from 'react';
import { Card } from '../ui/Card';
import { formatCurrency, formatPercent, t } from '../i18n';
import { categoryName } from '../cash/transactionForm';
import type { topCategories } from './overview';

type Rows = ReturnType<typeof topCategories>;

export interface CategoryBreakdownProps {
  year: number;
  income: Rows;
  expense: Rows;
}

export function CategoryBreakdown({ year, income, expense }: CategoryBreakdownProps): JSX.Element {
  const [kind, setKind] = useState<'expense' | 'income'>('expense');
  const rows = kind === 'expense' ? expense : income;
  const options = [
    { id: 'expense' as const, label: t('trend.categories.expense') },
    { id: 'income' as const, label: t('trend.categories.income') },
  ];

  return (
    <Card title={t('trend.categories.title')}>
      <div className="flex flex-col gap-4">
        <div role="group" aria-label={t('trend.categories.kind')} className="flex gap-2">
          {options.map((o) => (
            <button
              key={o.id}
              type="button"
              aria-pressed={kind === o.id}
              onClick={() => setKind(o.id)}
              className={`min-h-11 rounded-control border px-4 text-sm font-semibold ${
                kind === o.id
                  ? 'border-primary bg-primary text-on-primary'
                  : 'border-border-strong bg-surface text-foreground hover:bg-surface-muted'
              }`}
            >
              {o.label}
            </button>
          ))}
        </div>
        {rows.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            {t(kind === 'expense' ? 'trend.categories.emptyExpense' : 'trend.categories.emptyIncome', { year })}
          </p>
        ) : (
          <ul className="flex flex-col gap-3">
            {rows.map((r) => (
              <li key={r.category} className="flex flex-col gap-1">
                <div className="flex items-baseline justify-between gap-3 text-sm">
                  <span className="min-w-0 break-words text-foreground">{categoryName(r.category)}</span>
                  <span className="shrink-0 tabular-nums text-foreground">
                    {`${formatCurrency(r.amount)} ${formatPercent(r.share)}`}
                  </span>
                </div>
                <div aria-hidden="true" className="h-2 overflow-hidden rounded-control bg-surface-muted">
                  <div
                    className={`h-full ${kind === 'expense' ? 'bg-danger' : 'bg-success'}`}
                    style={{ width: `${Math.round(r.share * 100)}%` }}
                  />
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Card>
  );
}
