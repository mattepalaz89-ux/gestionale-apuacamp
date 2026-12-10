// Scheda dell'iscritto (redesign 2b-1b): una sola per computer e telefono, nel pannello laterale.
import type { JSX, ReactNode } from 'react';
import { CameraOff, Check, CheckCircle2, Clock, CreditCard, Phone, Printer, Send, Tag, Trash2, UserCheck } from 'lucide-react';
import { Button } from '../ui/Button';
import { Icon } from '../ui/Icon';
import { SidePanel } from '../ui/SidePanel';
import { StatusBadge } from '../ui/StatusBadge';
import { formatCurrency, t } from '../i18n';
import { telHref } from './participants';
import { PaymentBadge, sendEmail, type ParticipantHandlers, type ParticipantView } from './participantBadges';

export interface ParticipantPanelProps {
  row: ParticipantView | null;
  eventName: string;
  handlers: ParticipantHandlers;
  onClose(): void;
}

// Link "Chiama" con l'aspetto del pulsante secondario (un <a> non può usare <Button>).
const CALL_LINK =
  'inline-flex min-h-11 items-center justify-center gap-2 rounded-control border border-border-strong bg-surface px-4 ' +
  'text-base font-semibold text-foreground transition-colors duration-150 hover:bg-surface-muted ' +
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus';

function Section({ title, children }: { title: string; children: ReactNode }): JSX.Element {
  return (
    <section className="flex flex-col gap-3">
      <h3 className="text-base font-semibold text-foreground">{title}</h3>
      {children}
    </section>
  );
}

function Item({ label, children }: { label: string; children: ReactNode }): JSX.Element {
  return (
    <div>
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd className="text-foreground">{children}</dd>
    </div>
  );
}

const nothing = () => <span className="text-muted-foreground">{t('events.panel.nothing')}</span>;

function PanelBody({ row, handlers }: { row: ParticipantView; handlers: ParticipantHandlers }): JSX.Element {
  const b = row.booking;
  const tel = telHref(b.parentPhone);
  const hasEmail = Boolean(handlers.emailHref(b));
  return (
    <div className="flex flex-col gap-6">
      <Section title={t('events.panel.needs')}>
        <dl className="flex flex-col gap-2">
          <Item label={t('events.panel.allergies')}>{row.needs.allergies || nothing()}</Item>
          <Item label={t('events.panel.conditions')}>{row.needs.conditions || nothing()}</Item>
          <Item label={t('events.panel.photo')}>
            {row.needs.noPhoto ? (
              <StatusBadge tone="warning" icon={CameraOff}>
                {t('events.panel.noPhoto')}
              </StatusBadge>
            ) : (
              nothing()
            )}
          </Item>
        </dl>
      </Section>

      <Section title={t('events.panel.contact')}>
        <dl className="flex flex-col gap-2">
          <Item label={t('events.panel.parent')}>{b.parentName || nothing()}</Item>
          {b.parentPhone && <Item label={t('events.panel.phone')}>{b.parentPhone}</Item>}
          {b.parentEmail && (
            <Item label={t('events.panel.email')}>
              <span className="break-all">{b.parentEmail}</span>
            </Item>
          )}
        </dl>
        {tel && (
          <a href={tel} className={CALL_LINK}>
            <Icon icon={Phone} />
            {t('events.panel.call')}
          </a>
        )}
      </Section>

      <Section title={t('events.panel.payment')}>
        <div className="flex flex-wrap items-center gap-2">
          <PaymentBadge state={row.payment} />
          <span>{t('events.panel.net', { amount: formatCurrency(b.totalPrice || 0) })}</span>
          {(b.discountAmount ?? 0) > 0 && (
            <span className="text-muted-foreground">
              {t('events.panel.discount', { amount: formatCurrency(b.discountAmount ?? 0) })}
              {b.discountLabel ? ` (${b.discountLabel})` : ''}
            </span>
          )}
          {(b.voucherApplied ?? 0) > 0 && (
            <span className="text-muted-foreground">
              {t('events.panel.voucher', { amount: formatCurrency(b.voucherApplied ?? 0) })}
            </span>
          )}
        </div>
        <div className="flex flex-col gap-2">
          {b.depositAmount > 0 && (
            <Button
              variant="secondary"
              icon={b.isDepositPaid ? Check : Clock}
              aria-pressed={b.isDepositPaid}
              onClick={() => handlers.onToggleDeposit(b)}
            >
              {t(b.isDepositPaid ? 'events.panel.depositPaid' : 'events.panel.markDeposit')} · {formatCurrency(b.depositAmount)}
            </Button>
          )}
          {b.balanceAmount > 0 && (
            <Button
              variant="secondary"
              icon={b.isBalancePaid ? Check : Clock}
              aria-pressed={b.isBalancePaid}
              onClick={() => handlers.onToggleBalance(b)}
            >
              {t(b.isBalancePaid ? 'events.panel.balancePaid' : 'events.panel.markBalance')} · {formatCurrency(b.balanceAmount)}
            </Button>
          )}
          <Button variant="ghost" icon={Tag} onClick={() => handlers.onOpenDiscount(b)}>
            {t('events.panel.changePrice')}
          </Button>
        </div>
      </Section>

      <Section title={t('events.panel.card')}>
        {row.cardDetails && <p>{row.cardDetails}</p>}
        <Button
          variant="secondary"
          icon={row.cardNeedsAction ? CreditCard : UserCheck}
          onClick={() => handlers.onOpenCard(b)}
        >
          {t(row.cardNeedsAction ? 'events.panel.cardRenew' : 'events.panel.cardView')}
        </Button>
      </Section>

      <Section title={t('events.panel.other')}>
        <div className="flex flex-col gap-2">
          <Button
            variant="secondary"
            icon={b.confirmed ? Clock : CheckCircle2}
            onClick={() => handlers.onToggleConfirmed(b)}
          >
            {t(b.confirmed ? 'events.panel.unconfirm' : 'events.panel.confirm')}
          </Button>
          <Button variant="secondary" icon={Printer} onClick={() => handlers.onReceipt(b)}>
            {t('events.participants.actions.receipt')}
          </Button>
          {hasEmail && (
            <Button variant="secondary" icon={Send} onClick={() => sendEmail(b, handlers)}>
              {t('events.participants.actions.email')}
            </Button>
          )}
          <Button variant="danger" icon={Trash2} onClick={() => handlers.onWithdraw(b)}>
            {t('events.participants.actions.withdraw')}
          </Button>
        </div>
      </Section>
    </div>
  );
}

export function ParticipantPanel({ row, eventName, handlers, onClose }: ParticipantPanelProps): JSX.Element {
  return (
    <SidePanel open={row !== null} title={row ? row.booking.childName : eventName} onClose={onClose}>
      {row && <PanelBody row={row} handlers={handlers} />}
    </SidePanel>
  );
}
