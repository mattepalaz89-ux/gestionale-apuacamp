// Prossime scadenze della pagina Oggi (redesign 2b-4, SCA-01): le più vicine; tutte le altre sono in Scadenze.
import type { JSX } from 'react';
import { ArrowRight, CalendarCheck, Plus } from 'lucide-react';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { EmptyState } from '../ui/EmptyState';
import { StatusBadge } from '../ui/StatusBadge';
import { t, tPlural } from '../i18n';
import type { CriticalDeadlineItem } from '../types';

export interface NextDeadlinesProps {
  /** Già filtrate e ordinate con `nearestDeadlines`. */
  deadlines: CriticalDeadlineItem[];
  /** Porta alla pagina Scadenze (elenco completo, nuova scadenza, modifica, elimina). */
  onOpenDeadlines(): void;
}

function When({ days }: { days: number }): JSX.Element {
  if (days < 0) return <StatusBadge tone="danger">{tPlural('today.deadlines.overdue', -days)}</StatusBadge>;
  if (days === 0) return <StatusBadge tone="danger">{t('today.deadlines.dueToday')}</StatusBadge>;
  if (days <= 20) return <StatusBadge tone="warning">{tPlural('today.deadlines.due', days)}</StatusBadge>;
  return <StatusBadge tone="neutral">{tPlural('today.deadlines.due', days)}</StatusBadge>;
}

export function NextDeadlines({ deadlines, onOpenDeadlines }: NextDeadlinesProps): JSX.Element {
  return (
    <Card title={t('today.deadlines.title')}>
      <div className="flex flex-col gap-4">
        {deadlines.length === 0 ? (
          <EmptyState icon={CalendarCheck} title={t('today.deadlines.empty')} />
        ) : (
          <ul className="flex flex-col divide-y divide-border">
            {deadlines.map((d) => (
              <li key={d.id} className="flex flex-col gap-1 py-3 first:pt-0 last:pb-0">
                <p className="break-words text-sm font-medium text-foreground">{d.title}</p>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm text-muted-foreground">{d.dueDateLabel}</span>
                  <When days={d.daysRemaining} />
                </div>
              </li>
            ))}
          </ul>
        )}
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" size="sm" icon={ArrowRight} onClick={onOpenDeadlines}>
            {t('today.deadlines.all')}
          </Button>
          <Button variant="ghost" size="sm" icon={Plus} onClick={onOpenDeadlines}>
            {t('today.deadlines.add')}
          </Button>
        </div>
      </div>
    </Card>
  );
}
