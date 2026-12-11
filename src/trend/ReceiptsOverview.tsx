// "Ricevute {anno}" della pagina Andamento (redesign 2b-3): dal registro ricevute.
import type { JSX } from 'react';
import { ArrowRight } from 'lucide-react';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { formatCurrency, t, tPlural } from '../i18n';
import type { receiptsOverview } from './overview';

export interface ReceiptsOverviewProps {
  year: number;
  overview: ReturnType<typeof receiptsOverview>;
  onOpenRegistry(): void;
}

export function ReceiptsOverview({ year, overview, onOpenRegistry }: ReceiptsOverviewProps): JSX.Element {
  return (
    <Card title={t('trend.receipts.title', { year })}>
      <div className="flex flex-col gap-2">
        <p className="text-sm text-foreground tabular-nums">
          {`${tPlural('trend.receipts.issued', overview.issued)} · ${formatCurrency(overview.amount)}`}
        </p>
        {overview.cancelled > 0 && (
          <p className="text-sm text-muted-foreground">{tPlural('trend.receipts.cancelled', overview.cancelled)}</p>
        )}
        <div>
          <Button variant="ghost" size="sm" icon={ArrowRight} onClick={onOpenRegistry}>
            {t('trend.receipts.open')}
          </Button>
        </div>
      </div>
    </Card>
  );
}
