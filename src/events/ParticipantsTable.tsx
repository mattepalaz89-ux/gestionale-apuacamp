// Iscritti su computer (redesign 2b-1b): tabella a 14 px, che scorre in orizzontale dentro il suo riquadro.
import type { JSX } from 'react';
import { Check, CheckCircle2, Clock, CreditCard, Mail, Printer, Send, Tag, Trash2, UserCheck } from 'lucide-react';
import { Button } from '../ui/Button';
import { MoreMenu, type MoreMenuItem } from '../ui/MoreMenu';
import { formatCurrency, t } from '../i18n';
import type { EventBooking } from '../types';
import { NeedsBadges, NewMemberBadge, sendEmail, type ParticipantHandlers, type ParticipantView } from './participantBadges';

export interface ParticipantRowsProps {
  rows: ParticipantView[];
  handlers: ParticipantHandlers;
}

/** Azioni meno frequenti di una riga, nel menu "Altre azioni per {nome}". */
export function participantMenuItems(b: EventBooking, handlers: ParticipantHandlers): MoreMenuItem[] {
  const items: MoreMenuItem[] = [
    { id: 'discount', label: t('events.participants.actions.discount'), icon: Tag, onSelect: () => handlers.onOpenDiscount(b) },
    { id: 'card', label: t('events.participants.actions.card'), icon: UserCheck, onSelect: () => handlers.onOpenCard(b) },
    { id: 'receipt', label: t('events.participants.actions.receipt'), icon: Printer, onSelect: () => handlers.onReceipt(b) },
  ];
  if (handlers.emailHref(b)) {
    items.push({ id: 'email', label: t('events.participants.actions.email'), icon: Send, onSelect: () => sendEmail(b, handlers) });
  }
  items.push({
    id: 'withdraw',
    label: t('events.participants.actions.withdraw'),
    icon: Trash2,
    tone: 'danger',
    onSelect: () => handlers.onWithdraw(b),
  });
  return items;
}

function AmountToggle(props: { kind: 'deposit' | 'balance'; amount: number; paid: boolean; onToggle: () => void }): JSX.Element {
  if (props.amount <= 0) {
    return <span className="text-muted-foreground">{t('events.participants.noAmount')}</span>;
  }
  const amount = formatCurrency(props.amount);
  const state =
    props.kind === 'deposit'
      ? t(props.paid ? 'events.participants.paidState' : 'events.participants.dueState')
      : t(props.paid ? 'events.participants.paidStateBalance' : 'events.participants.dueStateBalance');
  const label = t(props.kind === 'deposit' ? 'events.participants.depositLabel' : 'events.participants.balanceLabel', {
    amount,
    state,
  });
  return (
    <Button
      size="sm"
      variant={props.paid ? 'secondary' : 'ghost'}
      icon={props.paid ? Check : undefined}
      aria-pressed={props.paid}
      aria-label={label}
      title={label}
      onClick={props.onToggle}
      className="tabular-nums"
    >
      {amount}
    </Button>
  );
}

const TH = 'px-3 py-2 text-left font-medium text-muted-foreground whitespace-nowrap';
const TD = 'px-3 py-2 align-top whitespace-nowrap';
// Le azioni restano sempre visibili sul bordo destro anche quando la tabella scorre.
const STICKY = 'sticky right-0 border-l border-border';

export function ParticipantsTable({ rows, handlers }: ParticipantRowsProps): JSX.Element {
  return (
    <div className="overflow-x-auto">
      <table className="w-full border-collapse text-sm">
        <thead>
          <tr className="border-b border-border bg-surface-muted">
            <th scope="col" className={TH}>{t('events.participants.columns.name')}</th>
            <th scope="col" className={TH}>{t('events.participants.columns.parent')}</th>
            <th scope="col" className={TH}>{t('events.participants.columns.status')}</th>
            <th scope="col" className={TH}>{t('events.participants.columns.deposit')}</th>
            <th scope="col" className={TH}>{t('events.participants.columns.balance')}</th>
            <th scope="col" className={TH}>{t('events.participants.columns.card')}</th>
            <th scope="col" className={TH}>{t('events.participants.columns.email')}</th>
            <th scope="col" className={`${TH} ${STICKY} bg-surface-muted`}>
              <span className="sr-only">{t('events.participants.columns.actions')}</span>
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {rows.map((row) => {
            const b = row.booking;
            const emailSent = Boolean(b.confirmationEmailSent);
            return (
              <tr key={b.id}>
                <td className={TD}>
                  <button
                    type="button"
                    title={b.childName}
                    onClick={() => handlers.onOpen(b.id)}
                    className="block min-h-9 max-w-48 truncate rounded-control text-left font-semibold text-foreground underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
                  >
                    {b.childName}
                  </button>
                  {(!row.member || row.needs.hasAny) && (
                    <div className="mt-1 flex flex-wrap gap-1">
                      {!row.member && <NewMemberBadge />}
                      <NeedsBadges needs={row.needs} />
                    </div>
                  )}
                </td>
                <td className={TD}>
                  <span className="block max-w-48 truncate" title={b.parentName}>
                    {b.parentName}
                  </span>
                </td>
                <td className={TD}>
                  <Button
                    size="sm"
                    variant={b.confirmed ? 'secondary' : 'ghost'}
                    icon={b.confirmed ? CheckCircle2 : Clock}
                    aria-pressed={b.confirmed}
                    onClick={() => handlers.onToggleConfirmed(b)}
                  >
                    {t(b.confirmed ? 'events.participants.confirmed' : 'events.participants.waiting')}
                  </Button>
                </td>
                <td className={TD}>
                  <AmountToggle
                    kind="deposit"
                    amount={b.depositAmount}
                    paid={b.isDepositPaid}
                    onToggle={() => handlers.onToggleDeposit(b)}
                  />
                </td>
                <td className={TD}>
                  <AmountToggle
                    kind="balance"
                    amount={b.balanceAmount}
                    paid={b.isBalancePaid}
                    onToggle={() => handlers.onToggleBalance(b)}
                  />
                </td>
                <td className={TD}>
                  <Button
                    id={`btn-event-sync-card-${b.id}`}
                    size="sm"
                    variant={row.cardNeedsAction ? 'secondary' : 'ghost'}
                    icon={row.cardNeedsAction ? CreditCard : UserCheck}
                    title={row.cardDetails || undefined}
                    onClick={() => handlers.onOpenCard(b)}
                  >
                    {t(row.cardNeedsAction ? 'events.participants.cardAction' : 'events.participants.cardOk')}
                  </Button>
                </td>
                <td className={TD}>
                  <Button
                    size="sm"
                    variant={emailSent ? 'secondary' : 'ghost'}
                    icon={emailSent ? CheckCircle2 : Mail}
                    aria-pressed={emailSent}
                    onClick={() => handlers.onToggleEmail(b)}
                  >
                    {t(emailSent ? 'events.participants.emailSent' : 'events.participants.emailToSend')}
                  </Button>
                </td>
                <td className={`${TD} ${STICKY} bg-surface`}>
                  <MoreMenu
                    iconOnly
                    size="sm"
                    label={t('events.participants.moreFor', { name: b.childName })}
                    items={participantMenuItems(b, handlers)}
                  />
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
