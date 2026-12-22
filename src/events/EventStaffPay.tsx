// Compensi dello staff per l'evento (redesign 2b-1d): budget e lista.
// Pacchetto E-3: si registrano e si modificano nella scheda unica «Compenso» (la stessa di Staff e Cassa).
import type { JSX } from 'react';
import { AlertTriangle, Pencil, Plus, Trash2 } from 'lucide-react';
import { Button, IconButton } from '../ui/Button';
import { Icon } from '../ui/Icon';
import { formatCurrency, t } from '../i18n';
import type { StaffMember } from '../types';
import type { EventEconomics } from './EventSummary';
import { formatEventDate } from './format';

export interface EventStaffPayProps {
  economics: EventEconomics;
  staff: StaffMember[];
  annualTotal(staffId: string): number | null;
  /** Apre la scheda «Compenso» con l'evento già scelto. */
  onOpenStaffPay(): void;
  onEditStaffPay(txId: string): void;
  onRemoveTransaction(txId: string, mode: 'delete'): void;
}

export function EventStaffPay({
  economics: e,
  staff,
  annualTotal,
  onOpenStaffPay,
  onEditStaffPay,
  onRemoveTransaction,
}: EventStaffPayProps): JSX.Element {
  const over = e.remainingStaffBudget < 0;

  return (
    <section className="flex min-w-0 flex-col gap-4">
      <div className="flex items-baseline justify-between gap-2">
        <h4 className="text-base font-semibold text-foreground">{t('events.report.staff.title')}</h4>
        <span className="font-semibold text-foreground tabular-nums">{formatCurrency(e.totalStaffPaid)}</span>
      </div>
      {over ? (
        <p className="flex items-start gap-1 text-sm font-medium text-warning">
          <Icon icon={AlertTriangle} />
          {t('events.summary.overBudget', { amount: formatCurrency(-e.remainingStaffBudget) })}
        </p>
      ) : (
        <p className="text-sm text-muted-foreground">
          {t('events.report.staff.budget', {
            total: formatCurrency(e.netToDivide),
            paid: formatCurrency(e.totalStaffPaid),
            left: formatCurrency(e.remainingStaffBudget),
          })}
        </p>
      )}

      {staff.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t('events.report.staff.noStaff')}</p>
      ) : (
        <Button id="btn-register-event-staff-comp" variant="secondary" icon={Plus} onClick={onOpenStaffPay}>
          {t('events.report.staff.submit')}
        </Button>
      )}

      {e.eventStaffTransactions.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t('events.report.staff.empty')}</p>
      ) : (
        <ul className="flex flex-col divide-y divide-border">
          {e.eventStaffTransactions.map((tx) => {
            const worker = staff.find((s) => s.id === tx.staffId);
            const name = worker ? worker.name : tx.description;
            const year = worker ? annualTotal(worker.id) : null;
            return (
              <li key={tx.id} className="flex items-start justify-between gap-2 py-2">
                <div className="min-w-0">
                  <p className="break-words font-medium text-foreground">{name}</p>
                  <p className="text-sm text-muted-foreground">
                    {formatEventDate(tx.date)} · {tx.method}
                    {year !== null && ` · ${t('events.report.staff.yearTotal', { amount: formatCurrency(year) })}`}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  <span className="font-semibold text-foreground tabular-nums">{formatCurrency(tx.expense || 0)}</span>
                  <IconButton
                    icon={Pencil}
                    label={t('events.report.staff.edit', { name })}
                    onClick={() => onEditStaffPay(tx.id)}
                  />
                  <IconButton
                    icon={Trash2}
                    label={t('events.report.staff.remove', { name })}
                    onClick={() => onRemoveTransaction(tx.id, 'delete')}
                  />
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
