// Blocco "Elenco soci" (redesign 2b-5a, scelte 6–12): filtri, tabella o lista, 50 soci alla volta, vuoti, riepilogo.
import type { JSX } from 'react';
import { ChevronDown, SearchX, Upload, UserPlus, Users, X } from 'lucide-react';
import { Button } from '../ui/Button';
import { EmptyState } from '../ui/EmptyState';
import { t, tPlural } from '../i18n';
import type { AssociationProfile, Member } from '../types';
import {
  MEMBERS_PAGE_SIZE,
  NO_MEMBER_FILTERS,
  isMemberFiltered,
  visibleSlice,
  type MemberFilters,
  type MemberSort,
} from './registry';
import { MembersFilterBar, type Choice } from './MembersFilterBar';
import { MembersList } from './MembersList';
import { MembersTable } from './MembersTable';
import type { MemberRowHandlers } from './memberRow';

export interface MembersSummary {
  tessera365: number;
  types: readonly { id: string; label: string; count: number }[];
}

export interface MembersSectionProps {
  /** Tutti i soci in anagrafica. */
  total: number;
  /** I soci che rispettano i filtri, già ordinati. */
  rows: Member[];
  /** Da 1024 px la tabella, sotto la lista. */
  isDesktop: boolean;
  filters: MemberFilters;
  sort: MemberSort;
  cardTypes: readonly Choice[];
  groups: readonly Choice[];
  /** Quanti soci mostrare (50, poi 100, …). */
  limit: number;
  onShowMore(): void;
  onFiltersChange(f: MemberFilters): void;
  onSortChange(s: MemberSort): void;
  handlers: MemberRowHandlers;
  profile: AssociationProfile;
  onNewMember(): void;
  onImport(): void;
  /** Conteggi su tutta l'anagrafica. */
  summary: MembersSummary;
  /** Pacchetto E-2: credito dei buoni regalo per socio. */
  voucherCredits?: Record<string, number>;
}

export function MembersSection(props: MembersSectionProps): JSX.Element {
  const { rows, filters, total, isDesktop } = props;
  const { shown, remaining } = visibleSlice(rows, props.limit);
  const filtered = isMemberFiltered(filters);
  const rowProps = { rows: shown, profile: props.profile, handlers: props.handlers, voucherCredits: props.voucherCredits };

  return (
    <section
      aria-labelledby="members-registry-title"
      data-testid="members-registry"
      className="overflow-hidden rounded-card border border-border bg-surface"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-border px-4 py-3">
        <h2 id="members-registry-title" className="text-base font-semibold text-foreground">
          {t('members.list.title')}
        </h2>
        <p className="text-sm text-muted-foreground tabular-nums">
          {filtered ? t('members.list.filtered', { shown: rows.length, total }) : tPlural('members.list.total', total)}
        </p>
      </div>

      {total > 0 && (
        <MembersFilterBar
          filters={filters}
          sort={props.sort}
          isDesktop={isDesktop}
          cardTypes={props.cardTypes}
          groups={props.groups}
          onChange={props.onFiltersChange}
          onSortChange={props.onSortChange}
        />
      )}

      {total === 0 ? (
        <EmptyState
          icon={Users}
          title={t('members.empty.title')}
          description={t('members.empty.description')}
          action={
            <span className="flex flex-wrap justify-center gap-2">
              <Button icon={UserPlus} onClick={props.onNewMember}>
                {t('members.empty.add')}
              </Button>
              <Button variant="secondary" icon={Upload} onClick={props.onImport}>
                {t('members.empty.import')}
              </Button>
            </span>
          }
        />
      ) : rows.length === 0 ? (
        <EmptyState
          icon={SearchX}
          title={t('members.emptyFiltered.title')}
          description={t('members.emptyFiltered.description')}
          action={
            filtered ? (
              <Button variant="secondary" icon={X} onClick={() => props.onFiltersChange(NO_MEMBER_FILTERS)}>
                {t('members.filters.clear')}
              </Button>
            ) : undefined
          }
        />
      ) : isDesktop ? (
        <MembersTable {...rowProps} sort={props.sort} onSortChange={props.onSortChange} />
      ) : (
        <MembersList {...rowProps} />
      )}

      {remaining > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border px-4 py-3">
          <p className="text-sm text-muted-foreground tabular-nums">
            {t('members.list.seen', { shown: shown.length, total: rows.length })}
          </p>
          <Button variant="secondary" icon={ChevronDown} onClick={props.onShowMore}>
            {t('members.list.showMore', { count: Math.min(remaining, MEMBERS_PAGE_SIZE) })}
          </Button>
        </div>
      )}

      {total > 0 && (
        <p className="border-t border-border bg-surface-muted px-4 py-3 text-sm text-muted-foreground tabular-nums">
          {[
            `${t('members.list.tessera365')}: ${props.summary.tessera365}`,
            ...props.summary.types.map((ct) => `${ct.label}: ${ct.count}`),
          ].join(' · ')}
        </p>
      )}
    </section>
  );
}
