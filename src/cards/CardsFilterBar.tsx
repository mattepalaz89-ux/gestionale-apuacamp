// Filtri di Tessere e rinnovi (redesign 2b-6a, scelta 5, TES-03, 04): ricerca sempre visibile; sul telefono
// copertura, stato e ordine stanno dietro "Filtri", come in Soci.
import { useId, useState, type JSX } from 'react';
import { Search, SlidersHorizontal, X } from 'lucide-react';
import { Button } from '../ui/Button';
import { CONTROL_CLASS, Field } from '../ui/Field';
import { Icon } from '../ui/Icon';
import { t } from '../i18n';
import { MEMBER_SORT_OPTIONS, sortOptionValue, type MemberSort } from '../members/registry';
import { CARDS_STATUS_FILTERS, NO_CARDS_FILTERS, type CardsFilters, type CardsStatusFilter } from './cardsRegistry';

export interface CardsFilterBarProps {
  filters: CardsFilters;
  sort: MemberSort;
  isDesktop: boolean;
  coverages: readonly { id: string; label: string }[];
  /** Tessere in tutto, per "Tutte ({n})". */
  total: number;
  onChange(f: CardsFilters): void;
  onSortChange(s: MemberSort): void;
}

const activeCount = (f: CardsFilters): number => (f.coverage !== 'all' ? 1 : 0) + (f.status !== 'all' ? 1 : 0);
const isFiltered = (f: CardsFilters): boolean => activeCount(f) > 0 || f.search.trim() !== '';

export function CardsFilterBar(props: CardsFilterBarProps): JSX.Element {
  const { filters, isDesktop, onChange } = props;
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const count = activeCount(filters);
  const clear = isFiltered(filters) && (
    <Button variant="ghost" icon={X} onClick={() => onChange(NO_CARDS_FILTERS)}>
      {t('cards.filters.clear')}
    </Button>
  );

  return (
    <div className="flex flex-col gap-3 border-b border-border px-4 py-3">
      <div className="flex flex-wrap items-end gap-3">
        <div className="relative min-w-0 flex-1 basis-56">
          <label htmlFor="input-cards-search" className="sr-only">
            {t('cards.filters.search')}
          </label>
          <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-muted-foreground">
            <Icon icon={Search} />
          </span>
          <input
            id="input-cards-search"
            type="search"
            autoComplete="off"
            placeholder={t('cards.filters.searchPlaceholder')}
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
            {count > 0 ? t('cards.filters.filtersCount', { count }) : t('cards.filters.filters')}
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

function Controls({ filters, sort, isDesktop, coverages, total, onChange, onSortChange }: CardsFilterBarProps) {
  const width = isDesktop ? 'w-56' : 'w-full';
  return (
    <>
      <div className={isDesktop ? 'w-44' : 'w-full'}>
        <Field label={t('cards.filters.coverage')}>
          {(c) => (
            <select
              {...c}
              className={CONTROL_CLASS}
              value={filters.coverage}
              onChange={(e) => onChange({ ...filters, coverage: e.target.value })}
            >
              <option value="all">{t('cards.filters.allCoverages')}</option>
              {coverages.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.label}
                </option>
              ))}
            </select>
          )}
        </Field>
      </div>
      <div className={width}>
        <Field id="select-cards-status" label={t('cards.filters.status')}>
          {(c) => (
            <select
              {...c}
              className={CONTROL_CLASS}
              value={filters.status}
              onChange={(e) => onChange({ ...filters, status: e.target.value as CardsStatusFilter })}
            >
              {CARDS_STATUS_FILTERS.map((s) => (
                <option key={s} value={s}>
                  {s === 'all' ? t('cards.filters.statuses.all', { count: total }) : t(`cards.filters.statuses.${s}`)}
                </option>
              ))}
            </select>
          )}
        </Field>
      </div>
      <div className={width}>
        <Field id="select-cards-sort" label={t('cards.filters.sort')}>
          {(c) => (
            <select
              {...c}
              className={CONTROL_CLASS}
              value={sortOptionValue(sort)}
              onChange={(e) => {
                const option = MEMBER_SORT_OPTIONS.find((o) => o.value === e.target.value);
                if (option) onSortChange({ field: option.field, dir: option.dir });
              }}
            >
              {sortOptionValue(sort) === '' && <option value="">—</option>}
              {MEMBER_SORT_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>
                  {t(o.label)}
                </option>
              ))}
            </select>
          )}
        </Field>
      </div>
    </>
  );
}
