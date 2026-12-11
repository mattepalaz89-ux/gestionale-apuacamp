// Avvisi risolti e rimandati della pagina Oggi (redesign 2b-4, NOT-06).
import type { JSX } from 'react';
import { Archive, RotateCcw } from 'lucide-react';
import { Button } from '../ui/Button';
import { EmptyState } from '../ui/EmptyState';
import { StatusBadge } from '../ui/StatusBadge';
import { t } from '../i18n';
import type { NotificationItem, NotificationResolutionRecord } from '../types';

export interface ResolvedArchiveProps {
  items: { notification?: NotificationItem; record: NotificationResolutionRecord }[];
  onReopen(id: string): void;
}

export function ResolvedArchive({ items, onReopen }: ResolvedArchiveProps): JSX.Element {
  if (items.length === 0) return <EmptyState icon={Archive} title={t('today.archive.empty')} />;

  return (
    <ul
      aria-label={t('today.archive.title')}
      className="flex flex-col divide-y divide-border rounded-control border border-border"
    >
      {items.map(({ notification, record }) => (
        <li key={record.itemId} className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex min-w-0 flex-col gap-1">
            <div className="flex flex-wrap items-center gap-2">
              {record.status === 'resolved' ? (
                <StatusBadge tone="success">{t('today.archive.resolved')}</StatusBadge>
              ) : (
                <StatusBadge tone="warning">
                  {t('today.archive.postponed', { date: record.postponedUntilDate ?? '' })}
                </StatusBadge>
              )}
              <span className="min-w-0 break-words text-sm font-medium text-foreground">
                {notification?.title || record.originalTitle || record.itemId}
              </span>
            </div>
            <p className="text-sm text-muted-foreground">{t('today.archive.updated', { date: record.updatedAt })}</p>
            {record.note && (
              <p className="break-words text-sm text-foreground">{t('today.archive.note', { note: record.note })}</p>
            )}
          </div>
          <div className="shrink-0">
            <Button
              id={`btn-notif-reopen-${record.itemId}`}
              variant="secondary"
              size="sm"
              icon={RotateCcw}
              onClick={() => onReopen(record.itemId)}
            >
              {t('today.archive.reopen')}
            </Button>
          </div>
        </li>
      ))}
    </ul>
  );
}
