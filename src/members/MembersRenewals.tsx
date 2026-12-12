// Vista "Rinnovi e Tessera 365" (redesign 2b-5d, SOC-26): chi va rinnovato (o tutti), con lo stato della tessera
// scritto e "Rinnova tessera" su ogni riga. Tabella su computer, lista sul telefono, 50 alla volta.
import { useMemo, useState, type JSX } from 'react';
import { formatEventDate } from '../events/format';
import { ChevronDown, Clock, CreditCard, Eye, RefreshCw, Ticket, UserCheck } from 'lucide-react';
import { Button, IconButton } from '../ui/Button';
import { CONTROL_CLASS } from '../ui/Field';
import { EmptyState } from '../ui/EmptyState';
import { MoreMenu, type MoreMenuItem } from '../ui/MoreMenu';
import { StatusBadge, type StatusTone } from '../ui/StatusBadge';
import { t, tPlural } from '../i18n';
import type { AssociationProfile, Member } from '../types';
import { sortMembersList } from '../utils/finance';
import {
  DEFAULT_MEMBER_SORT,
  MEMBERS_PAGE_SIZE,
  MEMBER_SORT_OPTIONS,
  tessera365Count,
  visibleSlice,
  type MemberSort,
} from './registry';
import { CardSummary, cardLabel, type MemberRowHandlers } from './memberRow';
import { cardStatus, type CardStatus } from './renewal';

export interface MembersRenewalsProps {
  members: Member[];
  isDesktop: boolean;
  profile: AssociationProfile;
  handlers: MemberRowHandlers;
  /** Data di riferimento per scadenze e giorni mancanti. */
  today: Date;
}

type Show = 'toRenew' | 'all';

const TONE: Record<CardStatus['kind'], StatusTone> = {
  missing: 'warning',
  expired: 'danger',
  unpaid: 'danger',
  noExpiry: 'warning',
  expiring: 'warning',
  active: 'success',
};

function statusText(s: CardStatus): string {
  if (s.kind !== 'expiring') return t(`members.renewals.status.${s.kind}`);
  if (s.days === 0) return t('members.renewals.status.expiringToday');
  return tPlural('members.renewals.status.expiring', s.days ?? 0);
}

function CardStatusBadge({ status }: { status: CardStatus }): JSX.Element {
  const icon = status.kind === 'expiring' ? Clock : status.kind === 'missing' ? CreditCard : undefined;
  return (
    <StatusBadge tone={TONE[status.kind]} icon={icon}>
      {statusText(status)}
    </StatusBadge>
  );
}

const LINK =
  'block w-full break-words rounded-control text-left font-semibold text-foreground underline-offset-4 hover:underline ' +
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus';
const TH = 'px-3 py-2 text-left font-medium text-muted-foreground whitespace-nowrap';
const TD = 'px-3 py-2 align-top';

interface Row {
  m: Member;
  status: CardStatus;
}

function RenewalsTable({
  rows,
  profile,
  handlers,
}: {
  rows: Row[];
  profile: AssociationProfile;
  handlers: MemberRowHandlers;
}) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full border-collapse text-sm">
        <thead>
          <tr className="border-b border-border bg-surface-muted">
            <th scope="col" className={TH}>
              {t('members.renewals.columns.member')}
            </th>
            <th scope="col" className={TH}>
              {t('members.renewals.columns.parent')}
            </th>
            <th scope="col" className={TH}>
              {t('members.renewals.columns.card')}
            </th>
            <th scope="col" className={TH}>
              {t('members.renewals.columns.status')}
            </th>
            <th scope="col" className={TH}>
              <span className="sr-only">{t('members.renewals.columns.actions')}</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map(({ m, status }) => (
            <tr key={m.id} className="border-b border-border last:border-b-0">
              <td className={`${TD} min-w-48`}>
                <button type="button" onClick={() => handlers.onOpen(m)} className={LINK}>
                  {m.childName}
                </button>
                <span className={m.childFiscalCode ? 'font-mono text-muted-foreground' : 'text-warning'}>
                  {m.childFiscalCode || t('members.renewals.noFiscalCode')}
                </span>
              </td>
              <td className={`${TD} min-w-40 break-words`}>
                <span className="block text-foreground">{m.parentName}</span>
                {m.parentEmail && <span className="block break-all text-muted-foreground">{m.parentEmail}</span>}
              </td>
              <td className={TD}>
                <CardSummary m={m} profile={profile} />
              </td>
              <td className={TD}>
                <CardStatusBadge status={status} />
              </td>
              <td className={TD}>
                <span className="flex items-center justify-end gap-1">
                  <Button
                    id={`btn-member-renew-${m.id}`}
                    variant="secondary"
                    size="sm"
                    icon={RefreshCw}
                    aria-label={t('members.renewals.renewFor', { name: m.childName })}
                    onClick={() => handlers.onRenew(m)}
                  >
                    {t('members.renewals.renew')}
                  </Button>
                  <IconButton
                    icon={Eye}
                    label={t('members.renewals.openFor', { name: m.childName })}
                    onClick={() => handlers.onOpen(m)}
                  />
                  {handlers.onDigitalCard && (
                    <IconButton
                      icon={Ticket}
                      label={t('members.renewals.digitalCardFor', { name: m.childName })}
                      onClick={() => handlers.onDigitalCard?.(m)}
                    />
                  )}
                </span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function RenewalsList({
  rows,
  profile,
  handlers,
}: {
  rows: Row[];
  profile: AssociationProfile;
  handlers: MemberRowHandlers;
}) {
  return (
    <ul className="divide-y divide-border">
      {rows.map(({ m, status }) => {
        const items: MoreMenuItem[] = [
          { id: 'open', label: t('members.renewals.open'), icon: Eye, onSelect: () => handlers.onOpen(m) },
        ];
        if (handlers.onDigitalCard) {
          const open = handlers.onDigitalCard;
          items.push({ id: 'card', label: t('members.renewals.digitalCard'), icon: Ticket, onSelect: () => open(m) });
        }
        const details = [
          cardLabel(m, profile),
          m.membershipCardNumber || t('members.row.noCardNumber'),
          m.expiryDate && formatEventDate(m.expiryDate),
        ]
          .filter(Boolean)
          .join(' · ');
        return (
          <li key={m.id} className="flex items-start gap-2 py-3 pl-4 pr-2">
            <div className="flex min-w-0 flex-1 flex-col gap-2">
              <button type="button" onClick={() => handlers.onOpen(m)} className={LINK}>
                {m.childName}
              </button>
              <span className="break-words text-sm text-muted-foreground">{details}</span>
              <span className="flex flex-wrap items-center gap-2">
                <CardStatusBadge status={status} />
                <Button
                  id={`btn-member-renew-${m.id}`}
                  variant="secondary"
                  size="sm"
                  icon={RefreshCw}
                  aria-label={t('members.renewals.renewFor', { name: m.childName })}
                  onClick={() => handlers.onRenew(m)}
                >
                  {t('members.renewals.renew')}
                </Button>
              </span>
            </div>
            <MoreMenu iconOnly label={t('members.renewals.moreFor', { name: m.childName })} items={items} />
          </li>
        );
      })}
    </ul>
  );
}

export function MembersRenewals({ members, isDesktop, profile, handlers, today }: MembersRenewalsProps): JSX.Element {
  const [show, setShow] = useState<Show>('toRenew');
  const [sort, setSort] = useState<MemberSort>(DEFAULT_MEMBER_SORT);
  const [limit, setLimit] = useState(MEMBERS_PAGE_SIZE);

  const all = useMemo(() => members.map((m) => ({ m, status: cardStatus(m, today) })), [members, today]);
  const toRenew = useMemo(() => all.filter((r) => r.status.kind !== 'active'), [all]);
  const rows = useMemo(() => {
    const base = show === 'toRenew' ? toRenew : all;
    const byId = new Map(base.map((r) => [r.m.id, r]));
    return sortMembersList(
      base.map((r) => r.m),
      sort.field,
      sort.dir,
    ).flatMap((m) => byId.get(m.id) ?? []);
  }, [show, toRenew, all, sort]);
  const { shown, remaining } = visibleSlice(rows, limit);

  const choose = (next: Show) => {
    setShow(next);
    setLimit(MEMBERS_PAGE_SIZE);
  };
  const toggleClass = (active: boolean) =>
    'min-h-11 rounded-control px-3 text-sm font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus ' +
    (active ? 'bg-surface text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground');

  return (
    <section
      aria-labelledby="members-renewals-title"
      data-testid="members-renewals"
      className="overflow-hidden rounded-card border border-border bg-surface"
    >
      <div className="flex flex-col gap-3 border-b border-border px-4 py-3">
        <h2 id="members-renewals-title" className="text-base font-semibold text-foreground">
          {t('members.renewals.title')}
        </h2>
        <dl className="grid grid-cols-2 gap-3">
          <div className="flex flex-col gap-1 rounded-control bg-surface-muted px-3 py-2">
            <dt className="text-sm text-muted-foreground">{t('members.renewals.tessera365')}</dt>
            <dd className="text-lg font-semibold text-foreground tabular-nums">{tessera365Count(members)}</dd>
          </div>
          <div className="flex flex-col gap-1 rounded-control bg-surface-muted px-3 py-2">
            <dt className="text-sm text-muted-foreground">{t('members.renewals.toRenew')}</dt>
            <dd className="text-lg font-semibold text-foreground tabular-nums">{toRenew.length}</dd>
          </div>
        </dl>
      </div>

      {members.length > 0 && (
        <div className="flex flex-wrap items-end gap-3 border-b border-border px-4 py-3">
          <div
            role="group"
            aria-label={t('members.renewals.show')}
            className="flex flex-wrap gap-1 rounded-control bg-surface-muted p-1"
          >
            <button
              type="button"
              aria-pressed={show === 'toRenew'}
              className={toggleClass(show === 'toRenew')}
              onClick={() => choose('toRenew')}
            >
              {t('members.renewals.showToRenew', { count: toRenew.length })}
            </button>
            <button
              type="button"
              aria-pressed={show === 'all'}
              className={toggleClass(show === 'all')}
              onClick={() => choose('all')}
            >
              {t('members.renewals.showAll', { count: members.length })}
            </button>
          </div>
          <label className="flex min-w-48 flex-col gap-1 text-sm font-medium text-foreground">
            {t('members.renewals.sort')}
            <select
              className={CONTROL_CLASS}
              value={`${sort.field}-${sort.dir}`}
              onChange={(e) => {
                const opt = MEMBER_SORT_OPTIONS.find((o) => o.value === e.target.value);
                if (opt) setSort({ field: opt.field, dir: opt.dir });
              }}
            >
              {MEMBER_SORT_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>
                  {t(o.label)}
                </option>
              ))}
            </select>
          </label>
        </div>
      )}

      {rows.length === 0 ? (
        members.length === 0 ? (
          <EmptyState
            icon={CreditCard}
            title={t('members.renewals.emptyAll.title')}
            description={t('members.renewals.emptyAll.description')}
          />
        ) : (
          <EmptyState
            icon={UserCheck}
            title={t('members.renewals.emptyToRenew.title')}
            description={t('members.renewals.emptyToRenew.description')}
          />
        )
      ) : isDesktop ? (
        <RenewalsTable rows={shown} profile={profile} handlers={handlers} />
      ) : (
        <RenewalsList rows={shown} profile={profile} handlers={handlers} />
      )}

      {remaining > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border px-4 py-3">
          <p className="text-sm text-muted-foreground tabular-nums">
            {t('members.renewals.shown', { shown: shown.length, total: rows.length })}
          </p>
          <Button variant="secondary" icon={ChevronDown} onClick={() => setLimit((l) => l + MEMBERS_PAGE_SIZE)}>
            {t('members.renewals.showMore', { count: Math.min(remaining, MEMBERS_PAGE_SIZE) })}
          </Button>
        </div>
      )}
    </section>
  );
}
