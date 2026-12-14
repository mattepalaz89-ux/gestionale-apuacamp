// Elenco di Tessere e rinnovi (redesign 2b-6a, scelta 6, TES-05…08; nasce dalla vista Rinnovi di Soci, T7):
// tabella su computer, lista sul telefono, 50 alla volta, stato della tessera scritto.
import { useMemo, type JSX } from 'react';
import { ChevronDown, Clock, CreditCard, Hash, Pencil, Plus, Receipt, RefreshCw, Ticket, X } from 'lucide-react';
import { Button, IconButton } from '../ui/Button';
import { EmptyState } from '../ui/EmptyState';
import { MoreMenu, type MoreMenuItem } from '../ui/MoreMenu';
import { StatusBadge, type StatusTone } from '../ui/StatusBadge';
import { t, tPlural } from '../i18n';
import type { AssociationProfile, EventBooking, Member } from '../types';
import { formatEventDate } from '../events/format';
import { MEMBERS_PAGE_SIZE, visibleSlice } from '../members/registry';
import { CardSummary, cardLabel } from '../members/memberRow';
import { cardStatus, type CardStatus } from '../members/renewal';
import { enrolledBookings } from './cardsRegistry';

export interface CardRowHandlers {
  onRenew(m: Member): void;
  /** "Modifica tessera" e "Assegna numero". */
  onEdit(m: Member): void;
  onDigitalCard?(m: Member): void;
  onReceipt(m: Member): void;
}

export interface CardsListProps {
  rows: Member[];
  /** Tessere in tutto (prima dei filtri): 0 = elenco vuoto. */
  total: number;
  bookings: EventBooking[];
  isDesktop: boolean;
  profile: AssociationProfile;
  today: Date;
  limit: number;
  onShowMore(): void;
  handlers: CardRowHandlers;
  onClearFilters(): void;
  onNewCard(): void;
}

const TONE: Record<CardStatus['kind'], StatusTone> = {
  missing: 'warning',
  expired: 'danger',
  unpaid: 'danger',
  noExpiry: 'warning',
  expiring: 'warning',
  active: 'success',
};

function statusText(s: CardStatus): string {
  if (s.kind !== 'expiring') return t(`cards.status.${s.kind}`);
  if (s.days === 0) return t('cards.status.expiringToday');
  return tPlural('cards.status.expiring', s.days ?? 0);
}

export function CardStatusBadge({ status }: { status: CardStatus }): JSX.Element {
  const icon = status.kind === 'expiring' ? Clock : status.kind === 'missing' ? CreditCard : undefined;
  return (
    <StatusBadge tone={TONE[status.kind]} icon={icon}>
      {statusText(status)}
    </StatusBadge>
  );
}

export function cardRowMenuItems(m: Member, h: CardRowHandlers): MoreMenuItem[] {
  const items: MoreMenuItem[] = [];
  if (h.onDigitalCard) {
    const open = h.onDigitalCard;
    items.push({ id: 'digital', label: t('cards.row.digitalCard'), icon: Ticket, onSelect: () => open(m) });
  }
  items.push({ id: 'receipt', label: t('cards.row.receipt'), icon: Receipt, onSelect: () => h.onReceipt(m) });
  return items;
}

interface Row {
  m: Member;
  status: CardStatus;
  enrolled: number;
}

/** "Assegna numero" se la tessera non ha numero, altrimenti "Rinnova". */
function PrimaryAction({ row, handlers }: { row: Row; handlers: CardRowHandlers }) {
  const { m, status } = row;
  return status.kind === 'missing' ? (
    <Button
      id={`btn-card-assign-${m.id}`}
      variant="secondary"
      size="sm"
      icon={Hash}
      aria-label={t('cards.row.assignFor', { name: m.childName })}
      onClick={() => handlers.onEdit(m)}
    >
      {t('cards.row.assign')}
    </Button>
  ) : (
    <Button
      id={`btn-card-renew-${m.id}`}
      variant="secondary"
      size="sm"
      icon={RefreshCw}
      aria-label={t('cards.row.renewFor', { name: m.childName })}
      onClick={() => handlers.onRenew(m)}
    >
      {t('cards.row.renew')}
    </Button>
  );
}

function Enrolled({ count }: { count: number }) {
  if (count === 0) return null;
  return (
    <span className="w-fit rounded-control bg-info-soft px-1 text-sm text-info">
      {tPlural('cards.row.enrolled', count)}
    </span>
  );
}

function History({ m }: { m: Member }) {
  const count = m.cardHistory?.length ?? 0;
  if (count === 0) return null;
  return <span className="text-sm text-muted-foreground">{tPlural('cards.row.history', count)}</span>;
}

const TH = 'px-3 py-2 text-left font-medium text-muted-foreground whitespace-nowrap';
const TD = 'px-3 py-2 align-top';

function CardsTable({
  rows,
  profile,
  handlers,
}: {
  rows: Row[];
  profile: AssociationProfile;
  handlers: CardRowHandlers;
}) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full border-collapse text-sm">
        <thead>
          <tr className="border-b border-border bg-surface-muted">
            <th scope="col" className={TH}>
              {t('cards.columns.member')}
            </th>
            <th scope="col" className={TH}>
              {t('cards.columns.card')}
            </th>
            <th scope="col" className={TH}>
              {t('cards.columns.status')}
            </th>
            <th scope="col" className={TH}>
              <span className="sr-only">{t('cards.columns.actions')}</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.m.id} className="border-b border-border last:border-b-0">
              <td className={`${TD} min-w-48`}>
                <span className="flex flex-col gap-1">
                  <span className="break-words font-semibold text-foreground">{row.m.childName}</span>
                  <span className="break-words text-muted-foreground">
                    {t('cards.row.parent', { name: row.m.parentName || '—' })}
                  </span>
                  <Enrolled count={row.enrolled} />
                </span>
              </td>
              <td className={TD}>
                <span className="flex flex-col gap-1">
                  <CardSummary m={row.m} profile={profile} />
                  <History m={row.m} />
                </span>
              </td>
              <td className={TD}>
                <CardStatusBadge status={row.status} />
              </td>
              <td className={TD}>
                <span className="flex items-center justify-end gap-1">
                  <PrimaryAction row={row} handlers={handlers} />
                  <IconButton
                    id={`btn-card-edit-${row.m.id}`}
                    icon={Pencil}
                    label={t('cards.row.editFor', { name: row.m.childName })}
                    onClick={() => handlers.onEdit(row.m)}
                  />
                  <MoreMenu
                    iconOnly
                    label={t('cards.row.moreFor', { name: row.m.childName })}
                    items={cardRowMenuItems(row.m, handlers)}
                  />
                </span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function CardsPhoneList({
  rows,
  profile,
  handlers,
}: {
  rows: Row[];
  profile: AssociationProfile;
  handlers: CardRowHandlers;
}) {
  return (
    <ul className="divide-y divide-border">
      {rows.map((row) => {
        const { m } = row;
        const details = [
          cardLabel(m, profile),
          m.membershipCardNumber || t('members.row.noCardNumber'),
          m.expiryDate && formatEventDate(m.expiryDate),
        ]
          .filter(Boolean)
          .join(' · ');
        const items: MoreMenuItem[] = [
          { id: 'edit', label: t('cards.row.edit'), icon: Pencil, onSelect: () => handlers.onEdit(m) },
          ...cardRowMenuItems(m, handlers),
        ];
        return (
          <li key={m.id} className="flex items-start gap-2 py-3 pl-4 pr-2">
            <div className="flex min-w-0 flex-1 flex-col gap-2">
              <span className="break-words font-semibold text-foreground">{m.childName}</span>
              <span className="break-words text-sm text-muted-foreground">{details}</span>
              <Enrolled count={row.enrolled} />
              <History m={m} />
              <span className="flex flex-wrap items-center gap-2">
                <CardStatusBadge status={row.status} />
                <PrimaryAction row={row} handlers={handlers} />
              </span>
            </div>
            <MoreMenu iconOnly label={t('cards.row.moreFor', { name: m.childName })} items={items} />
          </li>
        );
      })}
    </ul>
  );
}

export function CardsList(props: CardsListProps): JSX.Element {
  const { rows, total, bookings, isDesktop, profile, today, limit, handlers } = props;
  const { shown, remaining } = visibleSlice(rows, limit);
  const shownRows = useMemo(
    () => shown.map((m) => ({ m, status: cardStatus(m, today), enrolled: enrolledBookings(m, bookings).length })),
    [shown, today, bookings],
  );

  if (rows.length === 0) {
    return total === 0 ? (
      <EmptyState
        icon={CreditCard}
        title={t('cards.empty.title')}
        description={t('cards.empty.description')}
        action={
          <Button icon={Plus} onClick={props.onNewCard}>
            {t('cards.header.newCard')}
          </Button>
        }
      />
    ) : (
      <EmptyState
        icon={CreditCard}
        title={t('cards.emptyFiltered.title')}
        description={t('cards.emptyFiltered.description')}
        action={
          <Button variant="secondary" icon={X} onClick={props.onClearFilters}>
            {t('cards.filters.clear')}
          </Button>
        }
      />
    );
  }

  return (
    <>
      {isDesktop ? (
        <CardsTable rows={shownRows} profile={profile} handlers={handlers} />
      ) : (
        <CardsPhoneList rows={shownRows} profile={profile} handlers={handlers} />
      )}
      {remaining > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border px-4 py-3">
          <p className="text-sm text-muted-foreground tabular-nums">
            {t('cards.shown', { shown: shown.length, total: rows.length })}
          </p>
          <Button variant="secondary" icon={ChevronDown} onClick={props.onShowMore}>
            {t('cards.showMore', { count: Math.min(remaining, MEMBERS_PAGE_SIZE) })}
          </Button>
        </div>
      )}
    </>
  );
}
