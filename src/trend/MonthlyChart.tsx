// "Mese per mese" della pagina Andamento (redesign 2b-3): entrate e uscite di ogni mese, leggibili a 390 px.
import type { JSX } from 'react';
import { CalendarRange } from 'lucide-react';
import { Card } from '../ui/Card';
import { EmptyState } from '../ui/EmptyState';
import { formatCurrency, formatMonth, t, tPlural } from '../i18n';
import type { MonthPoint } from './overview';

export interface MonthlyChartProps {
  year: number;
  months: MonthPoint[];
  /** Movimenti senza una data leggibile, che non sono nel grafico. */
  undated: number;
  /** Mese in evidenza, 1–12. */
  focus: number;
}

/** Larghezza della barra in percentuale del mese più alto; mai NaN. */
const width = (value: number, max: number) => `${max > 0 ? Math.round((value / max) * 100) : 0}%`;

interface BarProps {
  value: number;
  max: number;
  tone: 'income' | 'expense';
  /** Il mese in evidenza ha già lo sfondo grigio: la traccia diventa chiara per restare visibile. */
  highlighted: boolean;
}

function Bar({ value, max, tone, highlighted }: BarProps): JSX.Element {
  return (
    <div className="flex items-center gap-2">
      <div
        aria-hidden="true"
        className={`h-2 min-w-0 flex-1 overflow-hidden rounded-control ${highlighted ? 'bg-surface' : 'bg-surface-muted'}`}
      >
        <div
          className={`h-full ${tone === 'income' ? 'bg-success' : 'bg-danger'}`}
          style={{ width: width(value, max) }}
        />
      </div>
      <span className="w-24 shrink-0 text-right text-sm tabular-nums text-foreground">{formatCurrency(value)}</span>
    </div>
  );
}

export function MonthlyChart({ year, months, undated, focus }: MonthlyChartProps): JSX.Element {
  const max = Math.max(0, ...months.map((m) => Math.max(m.income, m.expense)));
  const current = months.find((m) => m.month === focus) ?? { month: focus, income: 0, expense: 0 };

  return (
    <Card title={t('trend.monthly.title')}>
      {max === 0 ? (
        <EmptyState icon={CalendarRange} title={t('trend.monthly.empty', { year })} />
      ) : (
        <div className="flex flex-col gap-4">
          <p className="text-sm text-foreground tabular-nums">
            {t('trend.monthly.focus', {
              month: formatMonth(focus),
              year,
              income: formatCurrency(current.income),
              expense: formatCurrency(current.expense),
            })}
          </p>
          <ol className="flex flex-col gap-1">
            {months.map((m) => (
              <li
                key={m.month}
                aria-current={m.month === focus ? 'date' : undefined}
                aria-label={t('trend.monthly.row', {
                  month: formatMonth(m.month),
                  income: formatCurrency(m.income),
                  expense: formatCurrency(m.expense),
                })}
                className={`grid grid-cols-6 items-center gap-2 rounded-control px-2 py-1 ${
                  m.month === focus ? 'bg-surface-muted' : ''
                }`}
              >
                <span className="col-span-1 text-sm font-semibold text-foreground">
                  {formatMonth(m.month, 'short')}
                </span>
                <div className="col-span-5 flex flex-col gap-1">
                  <Bar value={m.income} max={max} tone="income" highlighted={m.month === focus} />
                  <Bar value={m.expense} max={max} tone="expense" highlighted={m.month === focus} />
                </div>
              </li>
            ))}
          </ol>
          {undated > 0 && <p className="text-sm text-muted-foreground">{tPlural('trend.monthly.undated', undated)}</p>}
        </div>
      )}
    </Card>
  );
}
