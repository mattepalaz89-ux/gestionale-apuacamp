// Schede in alto della pagina Andamento (redesign 2b-3, CRU-01…04).
import type { JSX, ReactNode } from 'react';
import { ArrowDownLeft, ArrowRight, ArrowUpRight, ListTodo } from 'lucide-react';
import { Button } from '../ui/Button';
import { formatCurrency, t, tPlural } from '../i18n';
import type { calculateCashTotals } from '../utils/finance';
import type { pendingCollections } from './overview';

export interface TrendSummaryProps {
  totals: ReturnType<typeof calculateCashTotals>;
  year: number;
  /** Numero di movimenti in entrata dell'anno. */
  incomeCount: number;
  pending: ReturnType<typeof pendingCollections>;
  onOpenCash(): void;
  onOpenToday(): void;
  /** Apre la Cassa con le sole entrate o le sole uscite (pacchetto E-1). */
  onShowMovements(type: 'INCOME' | 'EXPENSE'): void;
}

const signed = (n: number) => (n < 0 ? `−${formatCurrency(-n)}` : `+${formatCurrency(n)}`);
const balanceClass = (n: number) => (n < 0 ? 'text-danger' : 'text-foreground');

function Tile({ title, children }: { title: string; children: ReactNode }): JSX.Element {
  return (
    <div className="flex flex-col gap-2 rounded-card border border-border bg-surface p-4">
      <h2 className="text-sm text-muted-foreground">{title}</h2>
      {children}
    </div>
  );
}

export function TrendSummary({
  totals,
  year,
  incomeCount,
  pending,
  onOpenCash,
  onOpenToday,
  onShowMovements,
}: TrendSummaryProps): JSX.Element {
  const accounts = [
    { id: 'banca', name: t('cash.summary.bank'), balance: totals.currentBank },
    { id: 'paypal', name: t('cash.summary.paypal'), balance: totals.currentPaypal },
    { id: 'cassa', name: t('cash.summary.cash'), balance: totals.currentCash },
    ...totals.customAccountBalances.map((a) => ({ id: a.id, name: a.name, balance: a.currentBalance })),
  ];
  const hasPending = pending.amount > 0 || pending.unpaidCards > 0;

  return (
    <section aria-label={t('trend.summary.label')} className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
      <Tile title={t('trend.summary.balance')}>
        <p className={`text-2xl font-semibold tabular-nums ${balanceClass(totals.currentTotal)}`}>
          {formatCurrency(totals.currentTotal)}
        </p>
        <dl className="flex flex-col gap-1 text-sm">
          {accounts.map((a) => (
            <div key={a.id} className="flex items-baseline justify-between gap-3">
              <dt className="min-w-0 break-words text-muted-foreground">{a.name}</dt>
              <dd className={`shrink-0 tabular-nums ${balanceClass(a.balance)}`}>{formatCurrency(a.balance)}</dd>
            </div>
          ))}
        </dl>
        <div className="mt-auto">
          <Button variant="ghost" size="sm" icon={ArrowRight} onClick={onOpenCash}>
            {t('trend.summary.openCash')}
          </Button>
        </div>
      </Tile>

      <Tile title={t('trend.summary.income', { year })}>
        <p className="text-2xl font-semibold tabular-nums text-success">{formatCurrency(totals.totalIncome)}</p>
        <p className="text-sm text-muted-foreground">{tPlural('trend.summary.movements', incomeCount)}</p>
        <div className="mt-auto">
          <Button
            id="btn-trend-show-income"
            variant="ghost"
            size="sm"
            icon={ArrowDownLeft}
            onClick={() => onShowMovements('INCOME')}
          >
            {t('trend.summary.showIncome')}
          </Button>
        </div>
      </Tile>

      <Tile title={t('trend.summary.expense', { year })}>
        <p className="text-2xl font-semibold tabular-nums text-danger">{formatCurrency(totals.totalExpense)}</p>
        <p className={`text-sm tabular-nums ${totals.netBalance < 0 ? 'text-danger' : 'text-muted-foreground'}`}>
          {t('trend.summary.difference', { amount: signed(totals.netBalance) })}
        </p>
        <div className="mt-auto">
          <Button
            id="btn-trend-show-expense"
            variant="ghost"
            size="sm"
            icon={ArrowUpRight}
            onClick={() => onShowMovements('EXPENSE')}
          >
            {t('trend.summary.showExpense')}
          </Button>
        </div>
      </Tile>

      <Tile title={t('trend.summary.pending')}>
        <p className={`text-2xl font-semibold tabular-nums ${hasPending ? 'text-warning' : 'text-foreground'}`}>
          {formatCurrency(pending.amount)}
        </p>
        <p className="text-sm text-muted-foreground">
          {`${tPlural('trend.summary.pendingBookings', pending.bookings)} · ${tPlural(
            'trend.summary.pendingCards',
            pending.unpaidCards,
          )}`}
        </p>
        <div className="mt-auto">
          <Button variant="ghost" size="sm" icon={ListTodo} onClick={onOpenToday}>
            {t('trend.summary.openToday')}
          </Button>
        </div>
      </Tile>
    </section>
  );
}
