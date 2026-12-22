// Report economico dell'evento (redesign 2b-1d): costi, fondo cassa, compensi dello staff.
import { useId, useState, type JSX } from 'react';
import { ChevronDown, ChevronUp, Wallet } from 'lucide-react';
import { Button } from '../ui/Button';
import { Icon } from '../ui/Icon';
import { t } from '../i18n';
import type { CashTransaction, StaffMember } from '../types';
import { EventCosts } from './EventCosts';
import { EventReserve } from './EventReserve';
import { EventStaffPay } from './EventStaffPay';
import type { EventEconomics } from './EventSummary';
import type { CostInput } from './reportForms';

export interface EventReportProps {
  economics: EventEconomics;
  /** Spese in cassa non ancora collegate a questo evento. */
  unlinkedExpenses: CashTransaction[];
  /** Collegare e scollegare richiede la modifica dei movimenti. */
  canLink: boolean;
  reserve: number | undefined;
  staff: StaffMember[];
  /** Totale ricevuto nell'anno dal collaboratore; null se non calcolabile. */
  annualTotal(staffId: string): number | null;
  onAddCost(v: CostInput): void;
  onLinkCost(txId: string): void;
  onRemoveTransaction(txId: string, mode: 'unlink' | 'delete'): void;
  onChangeReserve(value: number): void;
  /** Pacchetto E-3: la scheda unica «Compenso». */
  onOpenStaffPay(): void;
  onEditStaffPay(txId: string): void;
  /** Aperto all'inizio; predefinito true (come oggi). */
  defaultOpen?: boolean;
  /** Data proposta nei moduli; predefinita oggi. */
  today?: string;
}

const isoToday = (): string => new Date().toISOString().slice(0, 10);

export function EventReport(p: EventReportProps): JSX.Element {
  const [open, setOpen] = useState(p.defaultOpen ?? true);
  const bodyId = useId();
  const today = p.today ?? isoToday();
  return (
    <section data-testid="events-report" className="rounded-card border border-border bg-surface">
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
        <h3 className="flex items-center gap-2 text-base font-semibold text-foreground">
          <Icon icon={Wallet} />
          {t('events.report.title')}
        </h3>
        <Button
          id="btn-toggle-event-economic-report"
          variant="ghost"
          icon={open ? ChevronUp : ChevronDown}
          aria-expanded={open}
          aria-controls={open ? bodyId : undefined}
          onClick={() => setOpen((o) => !o)}
        >
          {open ? t('events.report.hide') : t('events.report.show')}
        </Button>
      </div>
      {open && (
        <div id={bodyId} className="grid grid-cols-1 gap-6 border-t border-border p-4 lg:grid-cols-3">
          <EventCosts
            total={p.economics.totalSustainedCosts}
            costs={p.economics.eventExpenseTransactions}
            unlinkedExpenses={p.unlinkedExpenses}
            canLink={p.canLink}
            today={today}
            onAddCost={p.onAddCost}
            onLinkCost={p.onLinkCost}
            onRemoveTransaction={p.onRemoveTransaction}
          />
          <EventReserve economics={p.economics} reserve={p.reserve} onChangeReserve={p.onChangeReserve} />
          <EventStaffPay
            economics={p.economics}
            staff={p.staff}
            annualTotal={p.annualTotal}
            onOpenStaffPay={p.onOpenStaffPay}
            onEditStaffPay={p.onEditStaffPay}
            onRemoveTransaction={p.onRemoveTransaction}
          />
        </div>
      )}
    </section>
  );
}
