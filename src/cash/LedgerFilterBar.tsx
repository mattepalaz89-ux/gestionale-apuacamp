// Filtri dei movimenti della Cassa (redesign 2b-2c, scelta 17): ricerca sempre visibile; sul telefono il resto
// sta dietro "Filtri", per non spingere i movimenti fuori schermo.
import { useId, useState, type JSX } from 'react';
import { Search, SlidersHorizontal, X } from 'lucide-react';
import { Button } from '../ui/Button';
import { CONTROL_CLASS, Field } from '../ui/Field';
import { Icon } from '../ui/Icon';
import { t } from '../i18n';
import type { CashCategory, PaymentMethod } from '../types';
import {
  NO_FILTERS,
  SORT_OPTIONS,
  activeFilterCount,
  isFiltered,
  type LedgerFilters,
  type LedgerSort,
  type LedgerType,
} from './ledger';
import { CASH_CATEGORIES, PAYMENT_METHODS, categoryName, methodName } from './transactionForm';

export interface LedgerFilterBarProps {
  filters: LedgerFilters;
  sort: LedgerSort;
  /** Da 1024 px tutti i filtri sono visibili. */
  isDesktop: boolean;
  onChange(f: LedgerFilters): void;
  onSortChange(s: LedgerSort): void;
}

const TYPES: {
  value: LedgerType;
  label: 'cash.ledger.typeAll' | 'cash.ledger.typeIncome' | 'cash.ledger.typeExpense';
}[] = [
  { value: 'ALL', label: 'cash.ledger.typeAll' },
  { value: 'INCOME', label: 'cash.ledger.typeIncome' },
  { value: 'EXPENSE', label: 'cash.ledger.typeExpense' },
];

export function LedgerFilterBar(props: LedgerFilterBarProps): JSX.Element {
  const { filters, isDesktop, onChange } = props;
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const count = activeFilterCount(filters);
  const clear = isFiltered(filters) && (
    <Button variant="ghost" icon={X} onClick={() => onChange(NO_FILTERS)}>
      {t('cash.ledger.clearFilters')}
    </Button>
  );

  return (
    <div className="flex flex-col gap-3 border-b border-border px-4 py-3">
      <div className="flex flex-wrap items-end gap-3">
        <div className="relative min-w-0 flex-1 basis-56">
          <label htmlFor="input-cashflow-search" className="sr-only">
            {t('cash.ledger.search')}
          </label>
          <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-muted-foreground">
            <Icon icon={Search} />
          </span>
          <input
            id="input-cashflow-search"
            type="search"
            autoComplete="off"
            placeholder={t('cash.ledger.searchPlaceholder')}
            className={`${CONTROL_CLASS} pl-12`}
            value={filters.search}
            onChange={(e) => onChange({ ...filters, search: e.target.value })}
          />
        </div>
        {!isDesktop && (
          <Button
            variant="secondary"
            icon={SlidersHorizontal}
            aria-expanded={open}
            aria-controls={panelId}
            onClick={() => setOpen((o) => !o)}
          >
            {count > 0 ? t('cash.ledger.filtersCount', { count: String(count) }) : t('cash.ledger.filters')}
          </Button>
        )}
        {isDesktop && <Controls {...props} />}
        {isDesktop && clear}
      </div>
      {!isDesktop && open && (
        <div id={panelId} className="flex flex-col gap-3">
          <Controls {...props} />
          {clear && <div>{clear}</div>}
        </div>
      )}
      {!isDesktop && !open && clear && <div>{clear}</div>}
    </div>
  );
}

function Controls({ filters, sort, isDesktop, onChange, onSortChange }: LedgerFilterBarProps): JSX.Element {
  const width = isDesktop ? 'w-48' : 'w-full';
  return (
    <>
      <div className={width}>
        <Field label={t('cash.ledger.category')}>
          {(c) => (
            <select
              {...c}
              className={CONTROL_CLASS}
              value={filters.category}
              onChange={(e) => onChange({ ...filters, category: e.target.value as 'ALL' | CashCategory })}
            >
              <option value="ALL">{t('cash.ledger.allCategories')}</option>
              {CASH_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {categoryName(cat)}
                </option>
              ))}
            </select>
          )}
        </Field>
      </div>
      <div className={width}>
        <Field label={t('cash.ledger.method')}>
          {(c) => (
            <select
              {...c}
              className={CONTROL_CLASS}
              value={filters.method}
              onChange={(e) => onChange({ ...filters, method: e.target.value as 'ALL' | PaymentMethod })}
            >
              <option value="ALL">{t('cash.ledger.allMethods')}</option>
              {PAYMENT_METHODS.map((m) => (
                <option key={m} value={m}>
                  {methodName(m)}
                </option>
              ))}
            </select>
          )}
        </Field>
      </div>
      <div
        role="group"
        aria-label={t('cash.ledger.type')}
        className="grid grid-cols-3 gap-1 rounded-control bg-surface-muted p-1"
      >
        {TYPES.map((type) => (
          <button
            key={type.value}
            type="button"
            aria-pressed={filters.type === type.value}
            onClick={() => onChange({ ...filters, type: type.value })}
            className={
              'min-h-9 rounded-control px-3 text-sm font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus ' +
              (filters.type === type.value
                ? 'bg-surface text-foreground shadow-sm'
                : 'text-muted-foreground hover:text-foreground')
            }
          >
            {t(type.label)}
          </button>
        ))}
      </div>
      <div className={isDesktop ? 'w-56' : 'w-full'}>
        <Field id="select-cashflow-sort" label={t('cash.ledger.sortLabel')}>
          {(c) => (
            <select
              {...c}
              className={CONTROL_CLASS}
              value={`${sort.field}:${sort.dir}`}
              onChange={(e) => {
                const option = SORT_OPTIONS.find((o) => o.value === e.target.value);
                if (option) onSortChange({ field: option.field, dir: option.dir });
              }}
            >
              {SORT_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          )}
        </Field>
      </div>
    </>
  );
}
