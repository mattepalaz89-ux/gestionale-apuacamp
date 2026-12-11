// Blocco "Movimenti" della Cassa (redesign 2b-2c, scelte 17–22): filtri, selezione, tabella o lista, vuoti.
import { useMemo, type JSX } from 'react';
import { Plus, SearchX, Trash2, Wallet, X } from 'lucide-react';
import { Button } from '../ui/Button';
import { EmptyState } from '../ui/EmptyState';
import { formatCurrency, t, tPlural } from '../i18n';
import type { CashTransaction, EventItem } from '../types';
import { NO_FILTERS, isFiltered, ledgerTotals, type LedgerFilters, type LedgerSort } from './ledger';
import { LedgerFilterBar } from './LedgerFilterBar';
import { LedgerList } from './LedgerList';
import { LedgerTable } from './LedgerTable';
import type { LedgerRowHandlers } from './ledgerRow';

export { ledgerMenuItems, type LedgerRowHandlers } from './ledgerRow';

export interface LedgerProps {
  year: number;
  /** Tutti i movimenti dell'anno. */
  total: number;
  /** I movimenti mostrati, già filtrati e ordinati. */
  rows: CashTransaction[];
  events: EventItem[];
  /** Da 1024 px la tabella, sotto la lista. */
  isDesktop: boolean;
  filters: LedgerFilters;
  sort: LedgerSort;
  onFiltersChange(f: LedgerFilters): void;
  onSortChange(s: LedgerSort): void;
  selected: ReadonlySet<string>;
  onToggleRow(id: string): void;
  /** Seleziona tutti i mostrati; se lo sono già, li deseleziona. */
  onToggleAllShown(): void;
  onClearSelection(): void;
  onDeleteSelected(): void;
  duplicateIds: ReadonlySet<string>;
  onOpenDuplicates?(): void;
  handlers: LedgerRowHandlers;
  onAddIncome(): void;
}

export function LedgerSection(props: LedgerProps): JSX.Element {
  const { rows, filters, selected, isDesktop } = props;
  const totals = ledgerTotals(rows);
  const eventNames = useMemo(() => new Map(props.events.map((ev) => [ev.id, ev.name])), [props.events]);
  const selectedCount = selected.size;
  const allSelected = rows.length > 0 && rows.every((tx) => selected.has(tx.id));
  const rowProps = {
    rows,
    selected,
    onToggleRow: props.onToggleRow,
    eventNames,
    duplicateIds: props.duplicateIds,
    onOpenDuplicates: props.onOpenDuplicates,
    handlers: props.handlers,
    hasEvents: props.events.length > 0,
  };

  return (
    <section
      aria-labelledby="cashflow-ledger-title"
      data-testid="cashflow-ledger"
      className="overflow-hidden rounded-card border border-border bg-surface"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-border px-4 py-3">
        <h2 id="cashflow-ledger-title" className="text-base font-semibold text-foreground">
          {t('cash.ledger.title')}
        </h2>
        <p className="text-sm text-muted-foreground tabular-nums">
          {t('cash.ledger.count', { shown: String(rows.length), total: String(props.total) })}
          {rows.length > 0 && (
            <>
              {' · '}
              {t('cash.ledger.totals', {
                income: `+${formatCurrency(totals.income)}`,
                expense: `−${formatCurrency(totals.expense)}`,
              })}
            </>
          )}
        </p>
      </div>

      {props.total > 0 && (
        <LedgerFilterBar
          filters={filters}
          sort={props.sort}
          isDesktop={isDesktop}
          onChange={props.onFiltersChange}
          onSortChange={props.onSortChange}
        />
      )}

      {selectedCount > 0 && (
        <div
          id="cashflow-bulk-selection-bar"
          className="flex flex-wrap items-center gap-2 border-b border-border bg-primary-soft px-4 py-2"
        >
          <p className="mr-auto text-sm font-semibold text-foreground" aria-live="polite">
            {tPlural('cash.ledger.selection', selectedCount, { count: String(selectedCount) })}
          </p>
          {!allSelected && rows.length > 0 && (
            <Button id="btn-cashflow-select-all-filtered" variant="ghost" onClick={props.onToggleAllShown}>
              {t('cash.ledger.selectAllShown', { count: String(rows.length) })}
            </Button>
          )}
          <Button variant="ghost" icon={X} onClick={props.onClearSelection}>
            {t('cash.ledger.deselect')}
          </Button>
          <Button
            id="btn-cashflow-bulk-delete-selected"
            variant="danger"
            icon={Trash2}
            onClick={props.onDeleteSelected}
          >
            {t('cash.ledger.deleteSelected', { count: String(selectedCount) })}
          </Button>
        </div>
      )}

      {props.total === 0 ? (
        <EmptyState
          icon={Wallet}
          title={t('cash.ledger.empty.title', { year: String(props.year) })}
          description={t('cash.ledger.empty.description')}
          action={
            <Button icon={Plus} onClick={props.onAddIncome}>
              {t('cash.ledger.empty.action')}
            </Button>
          }
        />
      ) : rows.length === 0 ? (
        <EmptyState
          icon={SearchX}
          title={t('cash.ledger.emptyFiltered.title')}
          description={t('cash.ledger.emptyFiltered.description')}
          action={
            isFiltered(filters) ? (
              <Button variant="secondary" icon={X} onClick={() => props.onFiltersChange(NO_FILTERS)}>
                {t('cash.ledger.clearFilters')}
              </Button>
            ) : undefined
          }
        />
      ) : isDesktop ? (
        <LedgerTable
          {...rowProps}
          sort={props.sort}
          onSortChange={props.onSortChange}
          allSelected={allSelected}
          onToggleAllShown={props.onToggleAllShown}
        />
      ) : (
        <LedgerList {...rowProps} />
      )}
    </section>
  );
}
