// Schede in alto della pagina Oggi (redesign 2b-4, NOT-01, CRU-04, CRU-01 in breve).
import type { JSX, ReactNode } from 'react';
import { AlertTriangle, ArrowRight, Clock, Info, Wallet, type LucideIcon } from 'lucide-react';
import { Button } from '../ui/Button';
import { Icon } from '../ui/Icon';
import { formatCurrency, t, tPlural } from '../i18n';
import type { calculateCashTotals } from '../utils/finance';
import type { todaySummary } from './overview';

export interface TodaySummaryProps {
  summary: ReturnType<typeof todaySummary>;
  totals: ReturnType<typeof calculateCashTotals>;
  onOpenCash(): void;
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

export function TodaySummary({ summary, totals, onOpenCash }: TodaySummaryProps): JSX.Element {
  return (
    <section aria-label={t('today.summary.label')} className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
      <Tile title={t('today.summary.urgent')} icon={AlertTriangle}>
        <p className={`text-2xl font-semibold tabular-nums ${summary.urgent > 0 ? 'text-danger' : 'text-foreground'}`}>
          {summary.urgent}
        </p>
        <p className="text-sm text-muted-foreground">{t('today.summary.urgentHint')}</p>
      </Tile>

      <Tile title={t('today.summary.toCheck')} icon={Info}>
        <p
          className={`text-2xl font-semibold tabular-nums ${summary.toCheck > 0 ? 'text-warning' : 'text-foreground'}`}
        >
          {summary.toCheck}
        </p>
        <p className="text-sm text-muted-foreground">{t('today.summary.toCheckHint')}</p>
      </Tile>

      <Tile title={t('today.summary.unpaid')} icon={Clock}>
        <p className="text-2xl font-semibold tabular-nums text-foreground">{formatCurrency(summary.unpaidAmount)}</p>
        <p className="text-sm text-muted-foreground">
          {tPlural('today.summary.unpaidBookings', summary.unpaidBookings)}
        </p>
      </Tile>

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
