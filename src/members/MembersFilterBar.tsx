// Filtri dell'elenco soci (redesign 2b-5a, scelte 6–7): ricerca sempre visibile; sul telefono il resto
// sta dietro "Filtri", come nella Cassa.
import { useId, useState, type JSX } from 'react';
import { Search, SlidersHorizontal, X } from 'lucide-react';
import { Button } from '../ui/Button';
import { CONTROL_CLASS, Field } from '../ui/Field';
import { Icon } from '../ui/Icon';
import { t } from '../i18n';
import {
  MEMBER_SORT_OPTIONS,
  NO_MEMBER_FILTERS,
  STATUS_FILTERS,
  activeMemberFilterCount,
  isMemberFiltered,
  sortOptionValue,
  type MemberFilters,
  type MemberSort,
  type MemberStatusFilter,
} from './registry';

export interface Choice {
  id: string;
  label: string;
}

export interface MembersFilterBarProps {
  filters: MemberFilters;
  sort: MemberSort;
  /** Da 1024 px tutti i filtri sono visibili. */
  isDesktop: boolean;
  cardTypes: readonly Choice[];
  groups: readonly Choice[];
  onChange(f: MemberFilters): void;
  onSortChange(s: MemberSort): void;
}

export function MembersFilterBar(props: MembersFilterBarProps): JSX.Element {
  const { filters, isDesktop, onChange } = props;
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const count = activeMemberFilterCount(filters);
  const clear = isMemberFiltered(filters) && (
    <Button variant="ghost" icon={X} onClick={() => onChange(NO_MEMBER_FILTERS)}>
      {t('members.filters.clear')}
    </Button>
  );

  return (
    <div className="flex flex-col gap-3 border-b border-border px-4 py-3">
      <div className="flex flex-wrap items-end gap-3">
        <div className="relative min-w-0 flex-1 basis-56">
          <label htmlFor="input-members-search" className="sr-only">
            {t('members.filters.search')}
          </label>
          <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-muted-foreground">
            <Icon icon={Search} />
          </span>
          <input
            id="input-members-search"
            type="search"
            autoComplete="off"
            placeholder={t('members.filters.searchPlaceholder')}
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
            {count > 0 ? t('members.filters.filtersCount', { count }) : t('members.filters.filters')}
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

function Controls({
  filters,
  sort,
  isDesktop,
  cardTypes,
  groups,
  onChange,
  onSortChange,
}: MembersFilterBarProps): JSX.Element {
  const width = isDesktop ? 'w-44' : 'w-full';
  return (
    <>
      <div className={width}>
        <Field label={t('members.filters.cardType')}>
          {(c) => (
            <select
              {...c}
              className={CONTROL_CLASS}
              value={filters.cardType}
              onChange={(e) => onChange({ ...filters, cardType: e.target.value })}
            >
              <option value="ALL">{t('members.filters.allCardTypes')}</option>
              {cardTypes.map((ct) => (
                <option key={ct.id} value={ct.id}>
                  {ct.label}
                </option>
              ))}
            </select>
          )}
        </Field>
      </div>
      <div className={width}>
        <Field label={t('members.filters.group')}>
          {(c) => (
            <select
              {...c}
              className={CONTROL_CLASS}
              value={filters.group}
              onChange={(e) => onChange({ ...filters, group: e.target.value })}
            >
              <option value="ALL">{t('members.filters.allGroups')}</option>
              {groups.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.label}
                </option>
              ))}
            </select>
          )}
        </Field>
      </div>
      <div className={isDesktop ? 'w-56' : 'w-full'}>
        <Field id="select-members-status-filter" label={t('members.filters.status')}>
          {(c) => (
            <select
              {...c}
              className={CONTROL_CLASS}
              value={filters.status}
              onChange={(e) => onChange({ ...filters, status: e.target.value as MemberStatusFilter })}
            >
              {STATUS_FILTERS.map((s) => (
                <option key={s} value={s}>
                  {t(`members.status.${s}`)}
                </option>
              ))}
            </select>
          )}
        </Field>
      </div>
      <div className={isDesktop ? 'w-56' : 'w-full'}>
        <Field id="select-members-sort" label={t('members.filters.sortLabel')}>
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
