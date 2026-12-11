// Spese ricorrenti della Cassa (redesign 2b-2d, RIC-01, 02, 04, 05): riquadro chiuso all'apertura, come oggi.
import { useId, useState, type JSX } from 'react';
import { Calendar, ChevronDown, ChevronUp, Layers, Plus, Repeat, Trash2 } from 'lucide-react';
import type { RecurringExpensePlan } from '../types';
import type { EvaluatedRecurringExpensePlan, RecurringExpenseOccurrence } from '../utils/recurringExpenses';
import { Button } from '../ui/Button';
import { EmptyState } from '../ui/EmptyState';
import { Icon } from '../ui/Icon';
import { MoreMenu } from '../ui/MoreMenu';
import { StatusBadge } from '../ui/StatusBadge';
import { formatCurrency, t, tPlural } from '../i18n';
import { durationSummary, frequencyName, recurringTotals } from './recurringForm';
import { categoryName, methodName } from './transactionForm';
import { formatTxDate } from './ledger';

export interface RecurringPlanHandlers {
  /** Registra in cassa le rate indicate (una, o tutte quelle da registrare del piano). */
  onRegister(plan: RecurringExpensePlan, occurrences: RecurringExpenseOccurrence[]): void;
  onDelete(plan: RecurringExpensePlan): void;
}

export interface RecurringSectionProps extends RecurringPlanHandlers {
  year: number;
  evaluated: EvaluatedRecurringExpensePlan[];
  onAdd(): void;
  onRegisterAll(): void;
  /** Aperto all'avvio (solo per le prove di resa; nella pagina parte chiuso). */
  defaultExpanded?: boolean;
}

export function RecurringSection(props: RecurringSectionProps): JSX.Element {
  const { year, evaluated, onAdd, onRegisterAll } = props;
  const [expanded, setExpanded] = useState(Boolean(props.defaultExpanded));
  const titleId = useId();
  const bodyId = useId();
  const totals = recurringTotals(evaluated);

  return (
    <section
      id="cashflow-recurring-expenses-panel"
      aria-labelledby={titleId}
      className="rounded-card border border-border bg-surface"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 p-4">
        <h2 id={titleId} className="min-w-0 flex-1">
          <button
            id="btn-toggle-recurring-expenses-panel"
            type="button"
            aria-expanded={expanded}
            aria-controls={bodyId}
            onClick={() => setExpanded((open) => !open)}
            className="flex min-h-11 w-full items-center gap-3 rounded-control text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
          >
            <Icon icon={Repeat} size="md" />
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="text-lg font-semibold text-foreground">{t('cash.recurring.title')}</span>
              <span className="text-sm text-muted-foreground tabular-nums">
                {tPlural('cash.recurring.plans', evaluated.length)}
                {totals.commitment > 0 &&
                  ` · ${t('cash.recurring.commitment', { year, amount: formatCurrency(totals.commitment) })}`}
              </span>
            </span>
            <Icon icon={expanded ? ChevronUp : ChevronDown} />
          </button>
        </h2>
        <div className="flex flex-wrap gap-2">
          {totals.unpaidCount > 0 && (
            <Button id="btn-register-all-recurring-year" variant="secondary" icon={Layers} onClick={onRegisterAll}>
              {t('cash.recurring.registerAll', {
                count: totals.unpaidCount,
                amount: formatCurrency(totals.remaining),
              })}
            </Button>
          )}
          <Button id="btn-open-new-recurring-expense" variant="secondary" icon={Plus} onClick={onAdd}>
            {t('cash.recurring.add')}
          </Button>
        </div>
      </div>

      {expanded && (
        <div id={bodyId} className="flex flex-col gap-4 border-t border-border p-4">
          {evaluated.length === 0 ? (
            <EmptyState
              icon={Repeat}
              title={t('cash.recurring.empty.title', { year })}
              description={t('cash.recurring.empty.description')}
              action={
                <Button variant="secondary" icon={Plus} onClick={onAdd}>
                  {t('cash.recurring.add')}
                </Button>
              }
            />
          ) : (
            <>
              <dl className="grid gap-3 rounded-control bg-surface-muted p-4 sm:grid-cols-3">
                <div>
                  <dt className="text-sm text-muted-foreground">{t('cash.recurring.totals.commitment', { year })}</dt>
                  <dd className="text-lg font-semibold tabular-nums text-foreground">
                    {formatCurrency(totals.commitment)}
                  </dd>
                </div>
                <div>
                  <dt className="text-sm text-muted-foreground">{t('cash.recurring.totals.paid')}</dt>
                  <dd className="text-lg font-semibold tabular-nums text-success">{formatCurrency(totals.paid)}</dd>
                </div>
                <div>
                  <dt className="text-sm text-muted-foreground">{t('cash.recurring.totals.remaining')}</dt>
                  <dd className="text-lg font-semibold tabular-nums text-foreground">
                    {`${formatCurrency(totals.remaining)} (${tPlural('cash.recurring.remainingCount', totals.unpaidCount)})`}
                  </dd>
                </div>
              </dl>
              <ul className="grid gap-3 lg:grid-cols-2">
                {evaluated.map((ep) => (
                  <RecurringPlanItem key={ep.plan.id} ep={ep} onRegister={props.onRegister} onDelete={props.onDelete} />
                ))}
              </ul>
            </>
          )}
        </div>
      )}
    </section>
  );
}

export interface RecurringPlanItemProps extends RecurringPlanHandlers {
  ep: EvaluatedRecurringExpensePlan;
  /** Calendario aperto all'avvio (solo per le prove di resa). */
  defaultCalendarOpen?: boolean;
}

/** Un piano: riepilogo, avanzamento, prossima rata, menu e calendario delle scadenze. */
export function RecurringPlanItem({
  ep,
  onRegister,
  onDelete,
  defaultCalendarOpen,
}: RecurringPlanItemProps): JSX.Element {
  const { plan } = ep;
  const [calendarOpen, setCalendarOpen] = useState(Boolean(defaultCalendarOpen));
  const calendarId = useId();
  const total = plan.durationMode === 'indeterminata' ? ep.activeYearOccurrences.length : ep.allOccurrences.length;
  const paid =
    plan.durationMode === 'indeterminata'
      ? ep.activeYearOccurrences.filter((o) => o.isPaidInCashFlow).length
      : ep.paidOccurrencesCount;
  const next = ep.nextUnpaidOccurrence;
  const unpaid = ep.unpaidActiveYearOccurrences;

  const items = [
    ...(unpaid.length > 1
      ? [
          {
            id: 'register-plan',
            label: t('cash.recurring.plan.registerPlan', { count: unpaid.length }),
            icon: Layers,
            onSelect: () => onRegister(plan, unpaid),
          },
        ]
      : []),
    {
      id: 'delete',
      label: t('cash.recurring.plan.delete'),
      icon: Trash2,
      tone: 'danger' as const,
      onSelect: () => onDelete(plan),
    },
  ];

  return (
    <li className="flex flex-col gap-3 rounded-card border border-border p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-1">
          <h3 className="break-words text-base font-semibold text-foreground">{plan.title}</h3>
          <p className="text-sm text-foreground tabular-nums">
            {[
              t('cash.recurring.plan.perInstallment', { amount: formatCurrency(plan.amount) }),
              frequencyName(plan.frequency),
              durationSummary(plan),
            ].join(' · ')}
          </p>
          <p className="text-sm text-muted-foreground">{`${categoryName(plan.category)} · ${methodName(plan.method)}`}</p>
        </div>
        <MoreMenu label={t('cash.recurring.plan.more', { title: plan.title })} iconOnly items={items} />
      </div>

      <div className="flex flex-col gap-1">
        <p className="text-sm text-muted-foreground">{t('cash.recurring.plan.progress', { paid, total })}</p>
        <div
          role="progressbar"
          aria-label={t('cash.recurring.plan.progress', { paid, total })}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={ep.completionPercent}
          className="h-2 w-full overflow-hidden rounded-control bg-surface-muted"
        >
          <div className="h-full bg-primary" style={{ width: `${ep.completionPercent}%` }} />
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        {next ? (
          <Button variant="secondary" icon={Plus} onClick={() => onRegister(plan, [next])}>
            {t('cash.recurring.plan.registerNext', { date: formatTxDate(next.date) })}
          </Button>
        ) : (
          <StatusBadge tone="success">{t('cash.recurring.plan.allPaid')}</StatusBadge>
        )}
        <Button
          variant="ghost"
          icon={Calendar}
          aria-expanded={calendarOpen}
          aria-controls={calendarId}
          onClick={() => setCalendarOpen((open) => !open)}
        >
          {t('cash.recurring.plan.calendar', { count: ep.activeYearOccurrences.length })}
        </Button>
      </div>

      {calendarOpen && (
        <ul id={calendarId} className="flex flex-col divide-y divide-border rounded-control border border-border">
          {ep.activeYearOccurrences.map((occ) => (
            <li key={occ.installmentNumber} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
              <span className="flex min-w-0 flex-col text-sm">
                <span className="tabular-nums text-muted-foreground">{formatTxDate(occ.date)}</span>
                <span className="break-words text-foreground">{occ.label}</span>
              </span>
              <span className="flex items-center gap-2">
                <span className="text-sm font-semibold tabular-nums text-foreground">{formatCurrency(occ.amount)}</span>
                {occ.isPaidInCashFlow ? (
                  <StatusBadge tone="success">{t('cash.recurring.plan.registered')}</StatusBadge>
                ) : (
                  <Button
                    variant="secondary"
                    aria-label={t('cash.recurring.plan.registerLabel', { label: occ.label })}
                    onClick={() => onRegister(plan, [occ])}
                  >
                    {t('cash.recurring.plan.register')}
                  </Button>
                )}
              </span>
            </li>
          ))}
        </ul>
      )}
    </li>
  );
}
