// Elenco di Scadenze (SCA-01, 04…11): casella «Fatta», data, giorni che mancano, stato, azione collegata,
// menu della riga. Stessa forma su computer e telefono: righe che vanno a capo, niente tabella.
import type { JSX } from 'react';
import {
  AlarmClock,
  ArrowRight,
  CalendarCheck,
  CalendarClock,
  CheckCircle2,
  Clock,
  EyeOff,
  NotebookPen,
  Pencil,
  Trash2,
  TriangleAlert,
  type LucideIcon,
} from 'lucide-react';
import type { CriticalDeadlineItem } from '../types';
import { Button } from '../ui/Button';
import { EmptyState } from '../ui/EmptyState';
import { MoreMenu, type MoreMenuItem } from '../ui/MoreMenu';
import { StatusBadge, type StatusTone } from '../ui/StatusBadge';
import { t, tPlural } from '../i18n';
import { formatIsoToDisplay } from '../utils/dates';

export const DEADLINES_PAGE_SIZE = 12;

const STATUS: Record<CriticalDeadlineItem['status'], { tone: StatusTone; icon: LucideIcon }> = {
  overdue: { tone: 'danger', icon: TriangleAlert },
  urgent: { tone: 'warning', icon: AlarmClock },
  upcoming: { tone: 'info', icon: Clock },
  scheduled: { tone: 'neutral', icon: CalendarClock },
  completed: { tone: 'success', icon: CheckCircle2 },
};

export function remainingLabel(d: CriticalDeadlineItem): string {
  if (d.daysRemaining < 0) return tPlural('deadlines.remaining.overdue', -d.daysRemaining);
  if (d.daysRemaining === 0) return t('deadlines.remaining.today');
  return tPlural('deadlines.remaining.days', d.daysRemaining);
}

/** Le descrizioni delle scadenze proposte iniziano con la nota salvata: si mostra a parte. */
function splitNote(description: string): { note: string | null; text: string } {
  const m = /^\[Nota registrata: "(.*?)"\] — (.*)$/s.exec(description);
  return m ? { note: m[1], text: m[2] } : { note: null, text: description };
}

export interface DeadlineRowHandlers {
  onToggle(d: CriticalDeadlineItem): void;
  onResolve(d: CriticalDeadlineItem): void;
  onPostpone(d: CriticalDeadlineItem): void;
  onEdit(d: CriticalDeadlineItem): void;
  onDelete(d: CriticalDeadlineItem): void;
  onHide(d: CriticalDeadlineItem): void;
  onOpenTab(tab: CriticalDeadlineItem['actionTab']): void;
}

export function deadlineRowMenuItems(d: CriticalDeadlineItem, h: DeadlineRowHandlers): MoreMenuItem[] {
  const items: MoreMenuItem[] = [];
  if (!d.isCompleted) {
    items.push({
      id: 'resolve',
      domId: `btn-resolve-note-${d.id}`,
      label: t('deadlines.row.resolve'),
      icon: NotebookPen,
      onSelect: () => h.onResolve(d),
    });
  }
  items.push(
    {
      id: 'postpone',
      domId: `btn-postpone-date-${d.id}`,
      label: t('deadlines.row.postpone'),
      icon: CalendarCheck,
      onSelect: () => h.onPostpone(d),
    },
    {
      id: 'edit',
      domId: `btn-edit-any-deadline-${d.id}`,
      label: t('deadlines.row.edit'),
      icon: Pencil,
      onSelect: () => h.onEdit(d),
    },
  );
  items.push(
    d.isCustom
      ? {
          id: 'delete',
          domId: `btn-delete-custom-deadline-${d.id}`,
          label: t('deadlines.row.delete'),
          icon: Trash2,
          tone: 'danger',
          onSelect: () => h.onDelete(d),
        }
      : {
          id: 'hide',
          domId: `btn-hide-proposed-deadline-${d.id}`,
          label: t('deadlines.row.hide'),
          icon: EyeOff,
          onSelect: () => h.onHide(d),
        },
  );
  return items;
}

function Row({ d, h }: { d: CriticalDeadlineItem; h: DeadlineRowHandlers }) {
  const status = STATUS[d.status];
  const { note, text } = splitNote(d.description);
  const meta = [
    formatIsoToDisplay(d.dueDate),
    d.isCompleted ? null : remainingLabel(d),
    t(`deadlines.categories.${d.category}`),
    d.isCustom ? t('deadlines.row.custom') : null,
  ].filter(Boolean);
  return (
    <li data-testid={`deadline-row-${d.id}`} className="flex items-start gap-3 p-4">
      <input
        id={`check-deadline-${d.id}`}
        type="checkbox"
        className="mt-1 size-4 shrink-0 accent-primary"
        aria-label={t('deadlines.row.done', { title: d.title })}
        checked={d.isCompleted}
        onChange={() => h.onToggle(d)}
      />
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className={`font-medium ${d.isCompleted ? 'text-muted-foreground line-through' : ''}`}>{d.title}</span>
          <StatusBadge tone={status.tone} icon={status.icon}>
            {t(`deadlines.status.${d.status}`)}
          </StatusBadge>
        </div>
        <p className="text-sm text-muted-foreground tabular-nums">{meta.join(' · ')}</p>
        {text && <p className="text-sm text-muted-foreground">{text}</p>}
        {note && <p className="text-sm">{note}</p>}
        {!d.isCompleted && (
          <div>
            <Button variant="secondary" icon={ArrowRight} onClick={() => h.onOpenTab(d.actionTab)}>
              {d.actionLabel}
            </Button>
          </div>
        )}
      </div>
      <MoreMenu iconOnly label={t('deadlines.row.more', { title: d.title })} items={deadlineRowMenuItems(d, h)} />
    </li>
  );
}

export function DeadlinesList({
  rows,
  limit,
  onShowAll,
  handlers,
}: {
  rows: CriticalDeadlineItem[];
  limit: number;
  onShowAll(): void;
  handlers: DeadlineRowHandlers;
}): JSX.Element {
  if (rows.length === 0) {
    return (
      <EmptyState icon={CalendarClock} title={t('deadlines.list.empty')} description={t('deadlines.list.emptyHint')} />
    );
  }
  const visible = rows.slice(0, limit);
  return (
    <div className="flex flex-col">
      <ul aria-label={t('deadlines.list.label')} className="flex flex-col divide-y divide-border">
        {visible.map((d) => (
          <Row key={d.id} d={d} h={handlers} />
        ))}
      </ul>
      {rows.length > visible.length && (
        <div className="border-t border-border p-4">
          <Button id="btn-toggle-expand-all-deadlines" variant="secondary" onClick={onShowAll}>
            {t('deadlines.list.showAll', { count: rows.length })}
          </Button>
        </div>
      )}
    </div>
  );
}
