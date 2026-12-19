// Avvisi della pagina Oggi (redesign 2b-4, NOT-05…09): filtri con i numeri, righe che si aprono, lista a pagine.
import { useState, type JSX, type ReactNode } from 'react';
import { CheckCircle2, ChevronDown, ChevronRight, Inbox } from 'lucide-react';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { EmptyState } from '../ui/EmptyState';
import { Icon } from '../ui/Icon';
import { StatusBadge, type StatusTone } from '../ui/StatusBadge';
import { t } from '../i18n';
import type { NotificationItem } from '../types';
import { countByFilter, matchesFilter, visibleCategories, type AlertFilter } from './overview';

export const PAGE_SIZE = 20;

export interface AlertListProps {
  notifications: NotificationItem[];
  archiveCount: number;
  filter: AlertFilter;
  onFilterChange(filter: AlertFilter): void;
  expandedId: string | null;
  onToggle(id: string): void;
  /** Contenuto della riga aperta (`AlertItem`). */
  renderExpanded(n: NotificationItem): ReactNode;
  /** Contenuto del filtro "Risolti e rimandati" (`ResolvedArchive`). */
  archive?: ReactNode;
}

const TONE: Record<NotificationItem['type'], StatusTone> = { urgent: 'danger', warning: 'warning', info: 'info' };

function FilterButton({
  id,
  pressed,
  onClick,
  children,
}: {
  id: string;
  pressed: boolean;
  onClick(): void;
  children: string;
}): JSX.Element {
  return (
    <Button id={id} variant={pressed ? 'primary' : 'secondary'} size="sm" aria-pressed={pressed} onClick={onClick}>
      {children}
    </Button>
  );
}

export function AlertList({
  notifications,
  archiveCount,
  filter,
  onFilterChange,
  expandedId,
  onToggle,
  renderExpanded,
  archive,
}: AlertListProps): JSX.Element {
  // Il numero di righe mostrate riparte da 20 a ogni cambio di filtro.
  const [shown, setShown] = useState<{ filter: AlertFilter; count: number }>({ filter, count: PAGE_SIZE });
  const limit = shown.filter === filter ? shown.count : PAGE_SIZE;

  const counts = countByFilter(notifications);
  const list = notifications.filter((n) => matchesFilter(n, filter));
  const visible = list.slice(0, limit);
  const remaining = list.length - visible.length;

  return (
    <Card title={t('today.alerts.title')}>
      <div className="flex flex-col gap-4">
        <div role="group" aria-label={t('today.alerts.filters')} className="flex flex-wrap gap-2">
          <FilterButton id="tab-notif-ALL" pressed={filter === 'ALL'} onClick={() => onFilterChange('ALL')}>
            {t('today.alerts.all', { count: counts.ALL })}
          </FilterButton>
          {(['URGENT', 'TO_CHECK'] as const)
            .filter((level) => counts[level] > 0 || filter === level)
            .map((level) => (
              <FilterButton
                key={level}
                id={`tab-notif-${level}`}
                pressed={filter === level}
                onClick={() => onFilterChange(level)}
              >
                {t(level === 'URGENT' ? 'today.alerts.urgentCount' : 'today.alerts.toCheckCount', {
                  count: counts[level],
                })}
              </FilterButton>
            ))}
          {visibleCategories(counts, filter).map((category) => (
            <FilterButton
              key={category}
              id={`tab-notif-${category}`}
              pressed={filter === category}
              onClick={() => onFilterChange(category)}
            >
              {t('today.alerts.categoryCount', {
                label: t(`today.alerts.category.${category}`),
                count: counts[category],
              })}
            </FilterButton>
          ))}
          <FilterButton
            id="tab-notif-resolved-archive"
            pressed={filter === 'RESOLVED_ARCHIVE'}
            onClick={() => onFilterChange('RESOLVED_ARCHIVE')}
          >
            {t('today.alerts.archive', { count: archiveCount })}
          </FilterButton>
        </div>

        {filter === 'RESOLVED_ARCHIVE' ? (
          archive
        ) : list.length === 0 ? (
          filter === 'ALL' ? (
            <EmptyState icon={CheckCircle2} title={t('today.alerts.emptyAll')} />
          ) : (
            <EmptyState icon={Inbox} title={t('today.alerts.emptyFilter')} />
          )
        ) : (
          <>
            <ul className="flex flex-col divide-y divide-border rounded-control border border-border">
              {visible.map((n) => {
                const expanded = expandedId === n.id;
                return (
                  <li key={n.id}>
                    <button
                      type="button"
                      aria-expanded={expanded}
                      onClick={() => onToggle(n.id)}
                      className="flex min-h-11 w-full items-center gap-3 px-4 py-3 text-left hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
                    >
                      <span className="flex min-w-0 flex-1 flex-col gap-1 sm:flex-row sm:items-center sm:gap-3">
                        <span className="shrink-0">
                          <StatusBadge tone={TONE[n.type]}>{t(`today.alerts.tone.${n.type}`)}</StatusBadge>
                        </span>
                        <span className="min-w-0 break-words text-sm font-medium text-foreground">{n.title}</span>
                        {/* Sul telefono la data va sotto il titolo, che così non si stringe. */}
                        <span className="text-sm tabular-nums text-muted-foreground sm:hidden">{n.date}</span>
                      </span>
                      <span className="hidden shrink-0 text-sm tabular-nums text-muted-foreground sm:inline">
                        {n.date}
                      </span>
                      <Icon icon={expanded ? ChevronDown : ChevronRight} />
                    </button>
                    {expanded && renderExpanded(n)}
                  </li>
                );
              })}
            </ul>
            {remaining > 0 && (
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm text-muted-foreground">
                  {t('today.alerts.shown', { shown: visible.length, total: list.length })}
                </p>
                <Button variant="secondary" size="sm" onClick={() => setShown({ filter, count: limit + PAGE_SIZE })}>
                  {t('today.alerts.showMore', { count: Math.min(PAGE_SIZE, remaining) })}
                </Button>
              </div>
            )}
          </>
        )}
      </div>
    </Card>
  );
}
