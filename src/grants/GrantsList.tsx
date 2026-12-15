// Elenco dei bandi (BAN-01): filtro per stato, righe con stato, ente, scadenze e importi; un tocco apre la scheda.
import type { JSX } from 'react';
import { Award, ChevronRight } from 'lucide-react';
import type { GrantItem, GrantStatus } from '../types';
import { CONTROL_CLASS } from '../ui/Field';
import { EmptyState } from '../ui/EmptyState';
import { Icon } from '../ui/Icon';
import { StatusBadge, type StatusTone } from '../ui/StatusBadge';
import { formatCurrency, t, tPlural } from '../i18n';
import { formatIsoToDisplay } from '../utils/dates';
import { deadlineInfo, GRANT_STATUSES, type DeadlineInfo } from './grantsPage';

export const GRANT_TONE: Record<GrantStatus, StatusTone> = {
  in_valutazione: 'neutral',
  in_preparazione: 'warning',
  presentato: 'info',
  approvato_finanziato: 'success',
  in_rendicontazione: 'info',
  chiuso_rendicontato: 'neutral',
  non_ammesso: 'danger',
};

/** «Domanda entro il 31/05/2027 · tra 9 giorni». */
export function deadlineLabel(kind: 'submission' | 'reporting', iso: string, d: DeadlineInfo | null): string {
  const base = t(`grants.deadline.${kind}`, { date: formatIsoToDisplay(iso) });
  if (!d) return base;
  const when =
    d.days < 0
      ? t('grants.deadline.past')
      : d.days === 0
        ? t('grants.deadline.today')
        : tPlural('grants.deadline.days', d.days);
  return `${base} · ${when}`;
}

export function GrantsList({
  grants,
  allCount,
  status,
  onStatus,
  now,
  onOpen,
}: {
  grants: GrantItem[];
  allCount: number;
  status: 'ALL' | GrantStatus;
  onStatus(status: 'ALL' | GrantStatus): void;
  now: Date;
  onOpen(grant: GrantItem): void;
}): JSX.Element {
  return (
    <section
      data-testid="grants-list"
      aria-label={t('grants.list.label')}
      className="rounded-card border border-border bg-surface"
    >
      <div className="flex flex-wrap items-end gap-4 border-b border-border p-4">
        <div className="flex min-w-0 flex-col gap-1">
          <label htmlFor="select-grants-status" className="text-sm font-medium">
            {t('grants.filters.status')}
          </label>
          <select
            id="select-grants-status"
            className={CONTROL_CLASS}
            value={status}
            onChange={(e) => onStatus(e.target.value as 'ALL' | GrantStatus)}
          >
            <option value="ALL">{t('grants.filters.all', { count: allCount })}</option>
            {GRANT_STATUSES.map((s) => (
              <option key={s} value={s}>
                {t(`grants.statuses.${s}`)}
              </option>
            ))}
          </select>
        </div>
      </div>
      {grants.length === 0 ? (
        <div className="p-4">
          <EmptyState
            icon={Award}
            title={allCount === 0 ? t('grants.list.empty') : t('grants.list.emptyFiltered')}
            description={allCount === 0 ? t('grants.list.emptyHint') : undefined}
          />
        </div>
      ) : (
        <ul className="divide-y divide-border">
          {grants.map((g) => {
            const d = deadlineInfo(g, now);
            return (
              <li key={g.id} data-testid={`grant-row-${g.id}`}>
                <button
                  type="button"
                  aria-label={t('grants.list.open', { title: g.title })}
                  onClick={() => onOpen(g)}
                  className="flex w-full items-start gap-3 p-4 text-left hover:bg-surface-muted focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus"
                >
                  <div className="flex min-w-0 flex-1 flex-col gap-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold break-words">{g.title}</span>
                      <StatusBadge tone={GRANT_TONE[g.status]}>{t(`grants.statuses.${g.status}`)}</StatusBadge>
                    </div>
                    {g.promoter && <span className="text-sm text-muted-foreground break-words">{g.promoter}</span>}
                    <span className="text-sm text-muted-foreground tabular-nums">
                      {(['submission', 'reporting'] as const)
                        .filter((k) => (k === 'submission' ? g.submissionDeadline : g.reportingDeadline))
                        .map((k, i) => {
                          const date = k === 'submission' ? g.submissionDeadline : g.reportingDeadline;
                          const info = d[k];
                          return (
                            <span key={k}>
                              {i > 0 && ' · '}
                              <span className={info?.urgent ? 'font-medium text-warning' : undefined}>
                                {deadlineLabel(k, date, info)}
                              </span>
                            </span>
                          );
                        })}
                    </span>
                    <span className="text-sm tabular-nums">
                      {t('grants.list.requested', { amount: formatCurrency(g.requestedAmount || 0) })}
                      {g.approvedAmount > 0 &&
                        ` · ${t('grants.list.approved', { amount: formatCurrency(g.approvedAmount) })}`}
                    </span>
                  </div>
                  <Icon icon={ChevronRight} />
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
