// Pezzi comuni di tabella e lista dei soci (redesign 2b-5a, scelte 8–9): azioni, stati che si cambiano
// con un clic e note, sempre con icona e testo.
import type { JSX } from 'react';
import {
  AlertTriangle,
  CameraOff,
  Check,
  CheckCircle2,
  Copy,
  CreditCard,
  FileSignature,
  IdCard,
  Mail,
  MailCheck,
  Receipt,
  RefreshCw,
  Send,
  StickyNote,
  XCircle,
  type LucideIcon,
} from 'lucide-react';
import { IconButton } from '../ui/Button';
import { Icon } from '../ui/Icon';
import type { MoreMenuItem } from '../ui/MoreMenu';
import { t } from '../i18n';
import type { AssociationProfile, Member } from '../types';
import { isMemberFormEmailSent } from '../utils/finance';
import { getInsuranceDisplayLabel } from '../utils/digitalCard';
import { formatEventDate } from '../events/format';

/** Azioni su un socio: le stesse di oggi, decise da MembersView. */
export interface MemberRowHandlers {
  onOpen(m: Member): void;
  onEdit(m: Member): void;
  onRenew(m: Member): void;
  onReceipt(m: Member): void;
  onConsent(m: Member): void;
  onDigitalCard?(m: Member): void;
  onTogglePaid(m: Member): void;
  onToggleConfirmationEmail(m: Member): void;
  onToggleFormEmail(m: Member): void;
  onToggleFormSigned(m: Member): void;
  onCopyFiscalCode(m: Member): void;
}

/** Come prima: l'email di conferma risulta inviata salvo `false` esplicito. */
export const confirmationSent = (m: Member): boolean => m.confirmationEmailSent !== false;

export const cardLabel = (m: Member, profile: AssociationProfile): string =>
  getInsuranceDisplayLabel(m.insuranceType, profile);

/** Azioni del menu "···". Sul telefono anche i quattro "Segna …", che sulla tabella sono pulsanti. */
export function memberMenuItems(m: Member, h: MemberRowHandlers, opts: { withToggles: boolean }): MoreMenuItem[] {
  const items: MoreMenuItem[] = [];
  if (opts.withToggles) {
    items.push(
      {
        id: 'paid',
        label: t(m.isPaid ? 'members.row.markUnpaid' : 'members.row.markPaid'),
        icon: CheckCircle2,
        onSelect: () => h.onTogglePaid(m),
      },
      {
        id: 'confirmation',
        label: t(confirmationSent(m) ? 'members.row.markConfirmationPending' : 'members.row.markConfirmationSent'),
        icon: Send,
        onSelect: () => h.onToggleConfirmationEmail(m),
      },
      {
        id: 'form-email',
        label: t(isMemberFormEmailSent(m) ? 'members.row.markFormEmailPending' : 'members.row.markFormEmailSent'),
        icon: Mail,
        onSelect: () => h.onToggleFormEmail(m),
      },
      {
        id: 'form-signed',
        label: t(m.formSignedAndArchived ? 'members.row.markUnsigned' : 'members.row.markSigned'),
        icon: FileSignature,
        onSelect: () => h.onToggleFormSigned(m),
      },
    );
  }
  items.push(
    { id: 'renew', label: t('members.row.renew'), icon: RefreshCw, onSelect: () => h.onRenew(m) },
    { id: 'receipt', label: t('members.row.receipt'), icon: Receipt, onSelect: () => h.onReceipt(m) },
    {
      id: 'consent',
      domId: `btn-member-consent-pdf-${m.id}`,
      label: t('members.row.consent'),
      icon: FileSignature,
      onSelect: () => h.onConsent(m),
    },
  );
  const onDigitalCard = h.onDigitalCard;
  if (onDigitalCard) {
    items.push({
      id: 'digital-card',
      domId: `btn-member-digital-card-${m.id}`,
      label: t('members.row.digitalCard'),
      icon: IdCard,
      onSelect: () => onDigitalCard(m),
    });
  }
  return items;
}

type ChipTone = 'success' | 'warning' | 'danger' | 'neutral';

// Classi scritte per intero: Tailwind non genera classi composte a pezzi.
const CHIP_TONE: Record<ChipTone, string> = {
  success: 'bg-success-soft text-success',
  warning: 'bg-warning-soft text-warning',
  danger: 'bg-danger-soft text-danger',
  neutral: 'bg-surface-muted text-muted-foreground',
};

/**
 * Stato che si cambia con un clic: il testo dice lo stato di adesso, il nome del socio è nel nome accessibile
 * e il suggerimento dice in cosa si cambia.
 */
export function ToggleChip(props: {
  id?: string;
  on: boolean;
  onLabel: string;
  offLabel: string;
  onIcon: LucideIcon;
  offIcon: LucideIcon;
  offTone?: ChipTone;
  name: string;
  onToggle(): void;
}): JSX.Element {
  const label = props.on ? props.onLabel : props.offLabel;
  const tone: ChipTone = props.on ? 'success' : (props.offTone ?? 'warning');
  return (
    <button
      id={props.id}
      type="button"
      aria-label={`${label}, ${props.name}`}
      title={t('members.row.switchTo', { state: props.on ? props.offLabel : props.onLabel })}
      onClick={props.onToggle}
      className={
        'inline-flex min-h-9 items-center gap-1 whitespace-nowrap rounded-control px-2 text-left text-sm font-medium ' +
        'hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus ' +
        CHIP_TONE[tone]
      }
    >
      <Icon icon={props.on ? props.onIcon : props.offIcon} />
      <span>{label}</span>
    </button>
  );
}

export function PaidToggle({ m, h }: { m: Member; h: MemberRowHandlers }): JSX.Element {
  return (
    <ToggleChip
      on={m.isPaid}
      onLabel={t('members.row.paid')}
      offLabel={t('members.row.unpaid')}
      onIcon={CheckCircle2}
      offIcon={XCircle}
      offTone="danger"
      name={m.childName}
      onToggle={() => h.onTogglePaid(m)}
    />
  );
}

export function ConfirmationToggle({ m, h }: { m: Member; h: MemberRowHandlers }): JSX.Element {
  return (
    <ToggleChip
      on={confirmationSent(m)}
      onLabel={t('members.row.confirmationSent')}
      offLabel={t('members.row.confirmationPending')}
      onIcon={MailCheck}
      offIcon={Send}
      name={m.childName}
      onToggle={() => h.onToggleConfirmationEmail(m)}
    />
  );
}

export function FormToggles({ m, h }: { m: Member; h: MemberRowHandlers }): JSX.Element {
  return (
    <span className="flex flex-col items-start gap-1">
      <ToggleChip
        id={`btn-toggle-form-email-${m.id}`}
        on={isMemberFormEmailSent(m)}
        onLabel={t('members.row.formEmailSent')}
        offLabel={t('members.row.formEmailPending')}
        onIcon={MailCheck}
        offIcon={Mail}
        offTone="neutral"
        name={m.childName}
        onToggle={() => h.onToggleFormEmail(m)}
      />
      <ToggleChip
        id={`btn-toggle-form-signed-${m.id}`}
        on={m.formSignedAndArchived}
        onLabel={t('members.row.formSigned')}
        offLabel={t('members.row.formUnsigned')}
        onIcon={Check}
        offIcon={FileSignature}
        name={m.childName}
        onToggle={() => h.onToggleFormSigned(m)}
      />
    </span>
  );
}

/** Codice fiscale con "Copia" (SOC-13); senza codice, solo il testo "Codice fiscale mancante". */
export function FiscalCode({ m, h }: { m: Member; h: MemberRowHandlers }): JSX.Element {
  if (!m.childFiscalCode) {
    return <span className="text-sm text-warning">{t('members.row.noFiscalCode')}</span>;
  }
  return (
    <span className="inline-flex items-center gap-1">
      <span className="font-mono text-sm text-foreground">{m.childFiscalCode}</span>
      <IconButton
        icon={Copy}
        size="sm"
        variant="ghost"
        label={t('members.row.copyFiscalCode', { name: m.childName })}
        onClick={() => h.onCopyFiscalCode(m)}
      />
    </span>
  );
}

/** Allergie, condizioni e "Senza consenso foto": solo quelli presenti. */
export function MemberNotes({ m }: { m: Member }): JSX.Element | null {
  if (!m.allergies && !m.notesConditions && m.photoConsent) return null;
  return (
    <span className="flex flex-col gap-1 text-sm">
      {m.allergies && (
        <span className="flex items-start gap-1 text-danger">
          <Icon icon={AlertTriangle} />
          <span className="line-clamp-2 break-words">{t('members.row.allergies', { text: m.allergies })}</span>
        </span>
      )}
      {m.notesConditions && (
        <span className="flex items-start gap-1 text-foreground">
          <Icon icon={StickyNote} />
          <span className="line-clamp-2 break-words">{m.notesConditions}</span>
        </span>
      )}
      {!m.photoConsent && (
        <span className="flex items-start gap-1 text-danger">
          <Icon icon={CameraOff} />
          <span>{t('members.row.noPhoto')}</span>
        </span>
      )}
    </span>
  );
}

/** Tipo di tessera, "365", numero (o "Senza numero") e scadenza. */
export function CardSummary({ m, profile }: { m: Member; profile: AssociationProfile }): JSX.Element {
  return (
    <span className="flex flex-col gap-1 text-sm">
      <span className="inline-flex flex-wrap items-center gap-1">
        <Icon icon={CreditCard} />
        <span className="font-medium text-foreground">{cardLabel(m, profile)}</span>
        {m.cardValidityType === 'tessera_365' && (
          <span className="rounded-control bg-info-soft px-1 text-info">{t('members.row.tessera365')}</span>
        )}
      </span>
      <span className={m.membershipCardNumber ? 'font-mono text-foreground' : 'text-warning'}>
        {m.membershipCardNumber || t('members.row.noCardNumber')}
      </span>
      <span className="text-muted-foreground">
        {m.expiryDate ? t('members.row.expiry', { date: formatEventDate(m.expiryDate) }) : t('members.row.noExpiry')}
      </span>
    </span>
  );
}
