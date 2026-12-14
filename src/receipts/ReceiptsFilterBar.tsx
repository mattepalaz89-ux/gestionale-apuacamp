// Filtri del registro (RCF-02): ricerca, anno e stato, sempre visibili (sono solo tre).
import type { JSX } from 'react';
import { Search, X } from 'lucide-react';
import { Button } from '../ui/Button';
import { CONTROL_CLASS, Field } from '../ui/Field';
import { Icon } from '../ui/Icon';
import { t } from '../i18n';
import type { ReceiptFilters, ReceiptStatusFilter } from './receiptsRegistry';

export const NO_RECEIPT_FILTERS: ReceiptFilters = { year: 'ALL', status: 'ALL', query: '' };
const STATUSES: ReceiptStatusFilter[] = ['ALL', 'emessa', 'annullata'];

export interface ReceiptsFilterBarProps {
  filters: ReceiptFilters;
  years: number[];
  onChange(f: ReceiptFilters): void;
}

export function ReceiptsFilterBar({ filters, years, onChange }: ReceiptsFilterBarProps): JSX.Element {
  const filtered = filters.year !== 'ALL' || filters.status !== 'ALL' || filters.query.trim() !== '';
  return (
    <div className="flex flex-wrap items-end gap-3 border-b border-border px-4 py-3">
      <div className="relative min-w-0 flex-1 basis-56">
        <label htmlFor="input-receipts-search" className="sr-only">
          {t('receipts.filters.search')}
        </label>
        <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-muted-foreground">
          <Icon icon={Search} />
        </span>
        <input
          id="input-receipts-search"
          type="search"
          autoComplete="off"
          placeholder={t('receipts.filters.searchPlaceholder')}
          className={`${CONTROL_CLASS} pl-12`}
          value={filters.query}
          onChange={(e) => onChange({ ...filters, query: e.target.value })}
        />
      </div>
      <div className="w-full sm:w-40">
        <Field id="select-receipts-year" label={t('receipts.filters.year')}>
          {(c) => (
            <select
              {...c}
              className={CONTROL_CLASS}
              value={String(filters.year)}
              onChange={(e) =>
                onChange({ ...filters, year: e.target.value === 'ALL' ? 'ALL' : Number(e.target.value) })
              }
            >
              <option value="ALL">{t('receipts.filters.allYears')}</option>
              {years.map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>
          )}
        </Field>
      </div>
      <div className="w-full sm:w-56">
        <Field id="select-receipts-status" label={t('receipts.filters.status')}>
          {(c) => (
            <select
              {...c}
              className={CONTROL_CLASS}
              value={filters.status}
              onChange={(e) => onChange({ ...filters, status: e.target.value as ReceiptStatusFilter })}
            >
              {STATUSES.map((s) => (
                <option key={s} value={s}>
                  {t(`receipts.filters.statuses.${s}`)}
                </option>
              ))}
            </select>
          )}
        </Field>
      </div>
      {filtered && (
        <Button variant="ghost" icon={X} onClick={() => onChange(NO_RECEIPT_FILTERS)}>
          {t('receipts.filters.clear')}
        </Button>
      )}
    </div>
  );
}
