// Iscritti di un evento (redesign 2b-1b): tipi comuni e badge usati da tabella, lista e scheda.
import type { JSX } from 'react';
import { AlertTriangle, CameraOff, Check, Clock, CreditCard, StickyNote, UserPlus, XCircle, type LucideIcon } from 'lucide-react';
import { StatusBadge, type StatusTone } from '../ui/StatusBadge';
import { t } from '../i18n';
import type { EventBooking, Member } from '../types';
import type { ParticipantNeeds, PaymentState } from './participants';

/** Una riga della lista iscritti, già calcolata da EventsView. */
export interface ParticipantView {
  booking: EventBooking;
  member: Member | undefined;
  needs: ParticipantNeeds;
  payment: PaymentState;
  /** Il briefing segnala la tessera (stessa regola di oggi: cardStatus diverso da "ok"). */
  cardNeedsAction: boolean;
  /** Dettaglio della tessera dal briefing; vuoto se assente. */
  cardDetails: string;
}

/** Azioni su un iscritto: le stesse di oggi, decise da EventsView. */
export interface ParticipantHandlers {
  onOpen(bookingId: string): void;
  onToggleConfirmed(b: EventBooking): void;
  onToggleDeposit(b: EventBooking): void;
  onToggleBalance(b: EventBooking): void;
  onToggleEmail(b: EventBooking): void;
  onOpenCard(b: EventBooking): void;
  onOpenDiscount(b: EventBooking): void;
  onReceipt(b: EventBooking): void;
  /** Link dell'email precompilata; null senza email del genitore. */
  emailHref(b: EventBooking): string | null;
  onSendEmail(b: EventBooking): void;
  onWithdraw(b: EventBooking): void;
}

const PAYMENT: Record<PaymentState, { tone: StatusTone; icon: LucideIcon }> = {
  paid: { tone: 'success', icon: Check },
  deposit: { tone: 'warning', icon: Clock },
  due: { tone: 'danger', icon: XCircle },
};

/** "Pagato" / "Caparra versata" / "Da pagare", sempre con icona e testo. */
export function PaymentBadge({ state }: { state: PaymentState }): JSX.Element {
  return (
    <StatusBadge tone={PAYMENT[state].tone} icon={PAYMENT[state].icon}>
      {t(`events.participants.payment.${state}`)}
    </StatusBadge>
  );
}

/** "Allergie", "Note", "No foto": solo quelli presenti. */
export function NeedsBadges({ needs }: { needs: ParticipantNeeds }): JSX.Element | null {
  if (!needs.hasAny) return null;
  return (
    <>
      {needs.allergies && (
        <StatusBadge tone="danger" icon={AlertTriangle}>
          {t('events.participants.needs.allergies')}
        </StatusBadge>
      )}
      {needs.conditions && (
        <StatusBadge tone="info" icon={StickyNote}>
          {t('events.participants.needs.notes')}
        </StatusBadge>
      )}
      {needs.noPhoto && (
        <StatusBadge tone="warning" icon={CameraOff}>
          {t('events.participants.needs.noPhoto')}
        </StatusBadge>
      )}
    </>
  );
}

/** "Nuovo": l'iscritto non è ancora in anagrafica soci. */
export function NewMemberBadge(): JSX.Element {
  return (
    <span title={t('events.participants.newMemberTitle')}>
      <StatusBadge tone="info" icon={UserPlus}>
        {t('events.participants.newMember')}
      </StatusBadge>
    </span>
  );
}

/** "Tessera da sistemare" (lista del telefono). */
export function CardToFixBadge(): JSX.Element {
  return (
    <StatusBadge tone="warning" icon={CreditCard}>
      {t('events.participants.cardToFix')}
    </StatusBadge>
  );
}

/** Apre l'email precompilata (mailto) e la segna come inviata. */
export function sendEmail(b: EventBooking, handlers: ParticipantHandlers): void {
  const href = handlers.emailHref(b);
  if (!href) return;
  window.open(href, '_blank', 'noopener');
  handlers.onSendEmail(b);
}
