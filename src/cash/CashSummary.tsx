// Riepilogo dei saldi della Cassa (redesign 2b-2b, CAS-14).
import type { JSX } from 'react';
import { Pencil } from 'lucide-react';
import { Button } from '../ui/Button';
import { formatCurrency, t } from '../i18n';
import type { calculateCashTotals } from '../utils/finance';

export interface CashSummaryProps {
  totals: ReturnType<typeof calculateCashTotals>;
  onEditFunds: () => void;
}

/** Un saldo negativo si legge col segno meno ed è in rosso. */
const balanceClass = (n: number) => (n < 0 ? 'text-danger' : 'text-foreground');

export function CashSummary({ totals, onEditFunds }: CashSummaryProps): JSX.Element {
  const accounts = [
    { id: 'banca', name: t('cash.summary.bank'), balance: totals.currentBank },
    { id: 'paypal', name: t('cash.summary.paypal'), balance: totals.currentPaypal },
    { id: 'cassa', name: t('cash.summary.cash'), balance: totals.currentCash },
    ...totals.customAccountBalances.map((a) => ({ id: a.id, name: a.name, balance: a.currentBalance })),
  ];

  return (
    <section aria-label={t('cash.summary.title')} className="rounded-card border border-border bg-surface p-4">
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="col-span-2 lg:col-span-1">
          <p className="text-sm text-muted-foreground">{t('cash.summary.current')}</p>
          <p className={`text-2xl font-semibold tabular-nums ${balanceClass(totals.currentTotal)}`}>
            {formatCurrency(totals.currentTotal)}
          </p>
          <p className="text-sm text-muted-foreground tabular-nums">
            {t('cash.summary.initial', { amount: formatCurrency(totals.initialFund) })}
          </p>
        </div>
        <div>
          <p className="text-sm text-muted-foreground">{t('cash.summary.income')}</p>
          <p className="text-xl font-semibold tabular-nums text-success">{formatCurrency(totals.totalIncome)}</p>
        </div>
        <div>
          <p className="text-sm text-muted-foreground">{t('cash.summary.expense')}</p>
          <p className="text-xl font-semibold tabular-nums text-danger">{formatCurrency(totals.totalExpense)}</p>
        </div>
        <div className="col-span-2 flex flex-col gap-2 lg:col-span-1">
          <p className="text-sm text-muted-foreground">{t('cash.summary.byAccount')}</p>
          <dl className="flex flex-col gap-1 text-sm">
            {accounts.map((a) => (
              <div key={a.id} className="flex items-baseline justify-between gap-3">
                <dt className="min-w-0 break-words text-foreground">{a.name}</dt>
                <dd className={`shrink-0 tabular-nums ${balanceClass(a.balance)}`}>{formatCurrency(a.balance)}</dd>
              </div>
            ))}
          </dl>
        </div>
      </div>
      <div className="mt-4 flex justify-end border-t border-border pt-4">
        <Button id="btn-cashflow-open-funds" variant="secondary" icon={Pencil} onClick={onEditFunds}>
          {t('cash.summary.editFunds')}
        </Button>
      </div>
    </section>
  );
}
