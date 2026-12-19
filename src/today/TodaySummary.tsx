// Schede in alto della pagina Oggi (redesign 2b-4, NOT-01, CRU-04, CRU-01 in breve).
import type { JSX, ReactNode } from 'react';
import { AlertTriangle, ArrowRight, Clock, Info, Wallet, type LucideIcon } from 'lucide-react';
import { Button } from '../ui/Button';
import { Icon } from '../ui/Icon';
import { formatCurrency, t, tPlural } from '../i18n';
import type { calculateCashTotals } from '../utils/finance';
import type { AlertFilter, todaySummary } from './overview';

export interface TodaySummaryProps {
  summary: ReturnType<typeof todaySummary>;
  totals: ReturnType<typeof calculateCashTotals>;
  onOpenCash(): void;
  /** Clic su uno specchietto: mostra gli avvisi di quel tipo (pacchetto E-1). */
  onShowAlerts(filter: AlertFilter): void;
}

function Tile({ title, icon, children }: { title: string; icon: LucideIcon; children: ReactNode }): JSX.Element {
  return (
    <div className="flex flex-col gap-2 rounded-card border border-border bg-surface p-4">
      <h2 className="flex items-center gap-2 text-sm text-muted-foreground">
        <Icon icon={icon} />
        {title}
      </h2>
      {children}
    </div>
  );
}

/** Specchietto che si apre con un clic: tutto il riquadro è un pulsante. */
function TileButton({
  id,
  title,
  icon,
  onClick,
  children,
}: {
  id: string;
  title: string;
  icon: LucideIcon;
  onClick(): void;
  children: ReactNode;
}): JSX.Element {
  return (
    <button
      id={id}
      type="button"
      onClick={onClick}
      className="flex flex-col gap-2 rounded-card border border-border bg-surface p-4 text-left hover:border-border-strong hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
    >
      <span className="flex items-center gap-2 text-sm text-muted-foreground">
        <Icon icon={icon} />
        {title}
      </span>
      {children}
      <span className="mt-auto flex items-center gap-1 text-sm font-medium text-primary">
        {t('today.summary.showAlerts')}
        <Icon icon={ArrowRight} />
      </span>
    </button>
  );
}

export function TodaySummary({ summary, totals, onOpenCash, onShowAlerts }: TodaySummaryProps): JSX.Element {
  return (
    <section aria-label={t('today.summary.label')} className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
      <TileButton
        id="btn-today-show-urgent"
        title={t('today.summary.urgent')}
        icon={AlertTriangle}
        onClick={() => onShowAlerts('URGENT')}
      >
        <span
          className={`text-2xl font-semibold tabular-nums ${summary.urgent > 0 ? 'text-danger' : 'text-foreground'}`}
        >
          {summary.urgent}
        </span>
        <span className="text-sm text-muted-foreground">{t('today.summary.urgentHint')}</span>
      </TileButton>

      <TileButton
        id="btn-today-show-to-check"
        title={t('today.summary.toCheck')}
        icon={Info}
        onClick={() => onShowAlerts('TO_CHECK')}
      >
        <span
          className={`text-2xl font-semibold tabular-nums ${summary.toCheck > 0 ? 'text-warning' : 'text-foreground'}`}
        >
          {summary.toCheck}
        </span>
        <span className="text-sm text-muted-foreground">{t('today.summary.toCheckHint')}</span>
      </TileButton>

      <TileButton
        id="btn-today-show-unpaid"
        title={t('today.summary.unpaid')}
        icon={Clock}
        onClick={() => onShowAlerts('pagamenti')}
      >
        <span className="text-2xl font-semibold tabular-nums text-foreground">
          {formatCurrency(summary.unpaidAmount)}
        </span>
        <span className="text-sm text-muted-foreground">
          {tPlural('today.summary.unpaidBookings', summary.unpaidBookings)}
        </span>
      </TileButton>

      <Tile title={t('today.summary.balance')} icon={Wallet}>
        <p
          className={`text-2xl font-semibold tabular-nums ${
            totals.currentTotal < 0 ? 'text-danger' : 'text-foreground'
          }`}
        >
          {formatCurrency(totals.currentTotal)}
        </p>
        <div className="mt-auto">
          <Button variant="ghost" size="sm" icon={ArrowRight} onClick={onOpenCash}>
            {t('today.summary.openCash')}
          </Button>
        </div>
      </Tile>
    </section>
  );
}
