// Riepilogo economico dell'evento (redesign 2b-1c): gli stessi numeri di calculateEventFinancials.
import type { JSX, ReactNode } from 'react';
import { AlertTriangle } from 'lucide-react';
import { Icon } from '../ui/Icon';
import { formatCurrency, t, tPlural } from '../i18n';
import type { calculateEventFinancials } from '../utils/finance';

export type EventEconomics = ReturnType<typeof calculateEventFinancials>;

function Tile({ title, amount, children }: { title: string; amount: number; children: ReactNode }): JSX.Element {
  return (
    <div className="flex min-w-0 flex-col gap-1 rounded-control border border-border bg-surface-muted p-3">
      <dt className="text-sm text-muted-foreground">{title}</dt>
      <dd className="flex flex-col gap-1">
        <span className="text-lg font-semibold text-foreground tabular-nums">{formatCurrency(amount)}</span>
        <span className="text-sm text-muted-foreground">{children}</span>
      </dd>
    </div>
  );
}

export function EventSummary({ economics: e }: { economics: EventEconomics }): JSX.Element {
  const over = e.remainingStaffBudget < 0;
  return (
    <section data-testid="events-summary" className="flex flex-col gap-3 rounded-card border border-border bg-surface p-4">
      <h3 className="text-base font-semibold text-foreground">{t('events.summary.title')}</h3>
      <dl className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <Tile title={t('events.summary.collected')} amount={e.totalCollected}>
          {tPlural('events.summary.confirmed', e.confirmedCount)}
        </Tile>
        <Tile title={t('events.summary.costs')} amount={e.totalSustainedCosts}>
          {tPlural('events.summary.costMovements', e.eventExpenseTransactions.length)}
        </Tile>
        <Tile title={t('events.summary.reserve')} amount={e.reserveFund}>
          {t('events.summary.netInCash', { amount: formatCurrency(e.actualAssociationRemainder) })}
        </Tile>
        <Tile title={t('events.summary.forStaff')} amount={e.netToDivide}>
          {over ? (
            <span className="inline-flex items-start gap-1 font-medium text-warning">
              <Icon icon={AlertTriangle} />
              {t('events.summary.overBudget', { amount: formatCurrency(-e.remainingStaffBudget) })}
            </span>
          ) : (
            t('events.summary.staffBudget', {
              paid: formatCurrency(e.totalStaffPaid),
              left: formatCurrency(e.remainingStaffBudget),
            })
          )}
        </Tile>
        <Tile title={t('events.summary.staffPaid')} amount={e.totalStaffPaid}>
          {tPlural('events.summary.staffCount', e.eventStaffTransactions.length)}
          {' · '}
          {t('events.summary.perStaff', {
            count: String(e.targetStaff),
            amount: formatCurrency(e.perStaffShare),
          })}
        </Tile>
      </dl>
    </section>
  );
}
