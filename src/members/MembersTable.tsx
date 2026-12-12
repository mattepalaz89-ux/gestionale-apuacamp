// Soci su computer (redesign 2b-5a, scelta 8): tabella con le intestazioni che ordinano, stati che si cambiano
// con un clic e azioni a destra. Cinque colonne, così a 1280 px si vede tutto senza scorrere: le note stanno
// sotto il nome insieme al gruppo (che si ordina da "Ordina per"), quota e modulo nella stessa colonna.
import type { JSX } from 'react';
import { ArrowDown, ArrowUp, ArrowUpDown, Eye, Pencil, Phone, Ticket } from 'lucide-react';
import { Button, IconButton } from '../ui/Button';
import { Icon } from '../ui/Icon';
import { MoreMenu } from '../ui/MoreMenu';
import { formatCurrency, t, type MessageKey } from '../i18n';
import type { AssociationProfile, Member } from '../types';
import type { MemberSortField } from '../utils/finance';
import { nextMemberSort, type MemberSort } from './registry';
import {
  CardSummary,
  ConfirmationToggle,
  FiscalCode,
  FormToggles,
  MemberNotes,
  PaidToggle,
  memberMenuItems,
  type MemberRowHandlers,
} from './memberRow';

export interface MembersRowsProps {
  rows: Member[];
  profile: AssociationProfile;
  handlers: MemberRowHandlers;
}

export interface MembersTableProps extends MembersRowsProps {
  sort: MemberSort;
  onSortChange(s: MemberSort): void;
}

const COLUMNS: { label: MessageKey; field?: MemberSortField }[] = [
  { label: 'members.columns.member', field: 'childName' },
  { label: 'members.columns.parent', field: 'parentName' },
  { label: 'members.columns.card', field: 'expiryDate' },
  { label: 'members.columns.status', field: 'isPaid' },
];

const TH = 'px-3 py-2 text-left font-medium text-muted-foreground whitespace-nowrap';
const TD = 'px-3 py-2 align-top';
// Le azioni restano visibili sul bordo destro anche quando la tabella scorre.
const STICKY = 'sticky right-0 border-l border-border bg-surface';
const LINK =
  'rounded-control underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus';

export function MembersTable(props: MembersTableProps): JSX.Element {
  const { rows, sort, handlers, profile } = props;
  return (
    <div className="overflow-x-auto">
      <table className="w-full border-collapse text-sm">
        <thead>
          <tr className="border-b border-border bg-surface-muted">
            {COLUMNS.map((col) => {
              if (!col.field) {
                return (
                  <th key={col.label} scope="col" className={TH}>
                    {t(col.label)}
                  </th>
                );
              }
              const field = col.field;
              const active = sort.field === field;
              return (
                <th
                  key={col.label}
                  scope="col"
                  aria-sort={active ? (sort.dir === 'asc' ? 'ascending' : 'descending') : undefined}
                  className={TH}
                >
                  <button
                    type="button"
                    onClick={() => props.onSortChange(nextMemberSort(field, sort))}
                    className={
                      'inline-flex min-h-9 items-center gap-1 rounded-control font-medium hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus ' +
                      (active ? 'text-foreground' : '')
                    }
                  >
                    {t(col.label)}
                    <Icon icon={!active ? ArrowUpDown : sort.dir === 'asc' ? ArrowUp : ArrowDown} />
                  </button>
                </th>
              );
            })}
            <th scope="col" className={`${TH} sticky right-0 border-l border-border bg-surface-muted`}>
              <span className="sr-only">{t('members.columns.actions')}</span>
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {rows.map((m) => (
            <tr key={m.id}>
              <td className={`${TD} min-w-44`}>
                <span className="flex flex-col items-start gap-1">
                  <span className="flex flex-wrap items-center gap-2">
                    <button
                      id={`btn-member-quick-info-name-${m.id}`}
                      type="button"
                      onClick={() => handlers.onOpen(m)}
                      className={`text-left text-base font-semibold text-foreground ${LINK}`}
                    >
                      {m.childName}
                    </button>
                    {m.isMinor === false && (
                      <span className="rounded-control bg-info-soft px-1 text-info">{t('members.row.adult')}</span>
                    )}
                  </span>
                  <FiscalCode m={m} h={handlers} />
                  {(m.group || m.birthDate || m.birthPlace) && (
                    <span className="text-muted-foreground">
                      {[m.group, m.birthDate, m.birthPlace].filter(Boolean).join(' · ')}
                    </span>
                  )}
                  <MemberNotes m={m} />
                </span>
              </td>
              <td className={`${TD} min-w-44`}>
                <span className="flex flex-col items-start gap-1">
                  {m.parentName && <span className="font-medium text-foreground">{m.parentName}</span>}
                  {m.parentFiscalCode && m.parentFiscalCode !== m.childFiscalCode && (
                    <span className="font-mono text-muted-foreground">
                      {t('members.row.parentFiscalCode', { code: m.parentFiscalCode })}
                    </span>
                  )}
                  {m.parentEmail ? (
                    <a href={`mailto:${m.parentEmail}`} className={`break-all text-primary ${LINK}`}>
                      {m.parentEmail}
                    </a>
                  ) : (
                    <span className="text-muted-foreground">{t('members.row.noEmail')}</span>
                  )}
                  {m.parentPhone && (
                    <a
                      href={`tel:${m.parentPhone}`}
                      className={`inline-flex items-center gap-1 text-foreground ${LINK}`}
                    >
                      <Icon icon={Phone} />
                      {m.parentPhone}
                    </a>
                  )}
                </span>
              </td>
              <td className={`${TD} min-w-40`}>
                <CardSummary m={m} profile={profile} />
              </td>
              <td className={TD}>
                <span className="flex flex-col items-start gap-1">
                  <PaidToggle m={m} h={handlers} />
                  <ConfirmationToggle m={m} h={handlers} />
                  <FormToggles m={m} h={handlers} />
                  {(m.voucherBalance || 0) > 0 && (
                    <Button
                      size="sm"
                      variant="ghost"
                      icon={Ticket}
                      title={m.voucherNotes || undefined}
                      onClick={() => handlers.onEdit(m)}
                    >
                      {t('members.row.voucher', { amount: formatCurrency(m.voucherBalance || 0) })}
                    </Button>
                  )}
                </span>
              </td>
              <td className={`${TD} ${STICKY} whitespace-nowrap`}>
                <span className="flex items-center gap-1">
                  <IconButton
                    id={`btn-member-quick-info-${m.id}`}
                    size="sm"
                    icon={Eye}
                    label={t('members.row.openFor', { name: m.childName })}
                    onClick={() => handlers.onOpen(m)}
                  />
                  <IconButton
                    size="sm"
                    icon={Pencil}
                    label={t('members.row.editFor', { name: m.childName })}
                    onClick={() => handlers.onEdit(m)}
                  />
                  <MoreMenu
                    iconOnly
                    size="sm"
                    label={t('members.row.moreFor', { name: m.childName })}
                    items={memberMenuItems(m, handlers, { withToggles: false })}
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
