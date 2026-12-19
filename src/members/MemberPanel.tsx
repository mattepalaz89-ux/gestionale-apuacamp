// Scheda del socio (redesign 2b-5b): pannello laterale al posto del popup "Scheda Rapida Socio", con gli
// stessi dati in quattro parti, "Chiama" e "Scrivi" grandi e le azioni di oggi. Una sola per computer e telefono.
import type { JSX, ReactNode } from 'react';
import {
  Camera,
  CameraOff,
  Check,
  Copy,
  CreditCard,
  FileSignature,
  IdCard,
  Mail,
  MailCheck,
  Pencil,
  Phone,
  Receipt,
  RefreshCw,
  Trash2,
  type LucideIcon,
} from 'lucide-react';
import { Button, IconButton, type ButtonVariant } from '../ui/Button';
import { Icon } from '../ui/Icon';
import { SidePanel } from '../ui/SidePanel';
import { StatusBadge } from '../ui/StatusBadge';
import { formatCurrency, t } from '../i18n';
import type { AssociationProfile, Member } from '../types';
import { isMemberFormEmailSent } from '../utils/finance';
import { formatEventDate } from '../events/format';
import { telHref } from '../events/participants';
import { ConfirmationToggle, FiscalCode, PaidToggle, ToggleChip, cardLabel, type MemberRowHandlers } from './memberRow';

export interface MemberPanelHandlers extends MemberRowHandlers {
  onCopyText(text: string, kind: 'parentFiscalCode' | 'email'): void;
  onDelete(m: Member): void;
  /** Pacchetto E-2: apre «Buoni regalo» con i buoni del socio. */
  onOpenVouchers?(m: Member): void;
}

export interface MemberPanelAction {
  id: 'edit' | 'renew' | 'receipt' | 'consent' | 'digital-card' | 'delete';
  label: string;
  icon: LucideIcon;
  variant: ButtonVariant;
  onSelect(): void;
}

/** Azioni in fondo alla scheda (scelta 3): ognuna chiude la scheda e apre la finestra di oggi. */
export function memberPanelActions(
  m: Member,
  h: MemberPanelHandlers,
  close: () => void = () => {},
): MemberPanelAction[] {
  const run = (fn: (m: Member) => void) => () => {
    close();
    fn(m);
  };
  const actions: MemberPanelAction[] = [
    { id: 'edit', label: t('members.panel.actions.edit'), icon: Pencil, variant: 'primary', onSelect: run(h.onEdit) },
    {
      id: 'renew',
      label: t('members.panel.actions.renew'),
      icon: RefreshCw,
      variant: 'secondary',
      onSelect: run(h.onRenew),
    },
    {
      id: 'receipt',
      label: t('members.panel.actions.receipt'),
      icon: Receipt,
      variant: 'secondary',
      onSelect: run(h.onReceipt),
    },
    {
      id: 'consent',
      label: t('members.panel.actions.consent'),
      icon: FileSignature,
      variant: 'secondary',
      onSelect: run(h.onConsent),
    },
  ];
  if (h.onDigitalCard) {
    actions.push({
      id: 'digital-card',
      label: t('members.panel.actions.digitalCard'),
      icon: IdCard,
      variant: 'secondary',
      onSelect: run(h.onDigitalCard),
    });
  }
  actions.push({
    id: 'delete',
    label: t('members.panel.actions.delete'),
    icon: Trash2,
    variant: 'danger',
    onSelect: run(h.onDelete),
  });
  return actions;
}

// Link con l'aspetto del pulsante secondario grande (un <a> non può usare <Button>), come in Eventi.
const CONTACT_LINK =
  'inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-control border border-border-strong bg-surface px-4 ' +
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

const notSet = (): JSX.Element => <span className="text-muted-foreground">{t('members.panel.notSet')}</span>;

function Copyable({ value, label, onCopy }: { value: string; label: string; onCopy(): void }): JSX.Element {
  return (
    <span className="inline-flex max-w-full items-center gap-1">
      <span className="min-w-0 break-all">{value}</span>
      <IconButton icon={Copy} size="sm" variant="ghost" label={label} onClick={onCopy} />
    </span>
  );
}

export interface MemberPanelBodyProps {
  member: Member;
  /** Pacchetto E-2: credito dei buoni regalo del socio. */
  voucherCredit?: number;
  profile: AssociationProfile;
  handlers: MemberPanelHandlers;
}

export function MemberPanelBody({ member: m, voucherCredit = 0, profile, handlers: h }: MemberPanelBodyProps): JSX.Element {
  const tel = telHref(m.parentPhone);
  const email = (m.parentEmail || '').trim();
  const birth = [m.birthDate, m.birthPlace].filter(Boolean).join(' · ');
  return (
    <div id="member-quick-info-modal" className="flex flex-col gap-6">
      {/* "Chiama" e "Scrivi" in alto: sul telefono sono il compito più frequente (scelta 4). */}
      {(tel || email) && (
        <div className="flex flex-wrap gap-2">
          {tel && (
            <a href={tel} className={CONTACT_LINK}>
              <Icon icon={Phone} />
              {t('members.panel.call')}
            </a>
          )}
          {email && (
            <a href={`mailto:${email}`} className={CONTACT_LINK}>
              <Icon icon={Mail} />
              {t('members.panel.write')}
            </a>
          )}
        </div>
      )}
      <Section title={t('members.panel.person')}>
        <dl className="flex flex-col gap-2">
          <Item label={t('members.panel.fiscalCode')}>
            <FiscalCode m={m} h={h} />
          </Item>
          <Item label={t('members.panel.group')}>
            <span className="inline-flex flex-wrap items-center gap-2">
              {m.group || notSet()}
              {m.isMinor === false && (
                <span className="rounded-control bg-info-soft px-1 text-sm text-info">{t('members.row.adult')}</span>
              )}
            </span>
          </Item>
          <Item label={t('members.panel.birth')}>{birth || notSet()}</Item>
          {m.childAddress && <Item label={t('members.panel.address')}>{m.childAddress}</Item>}
        </dl>
      </Section>

      <Section title={t('members.panel.card')}>
        <div>
          <PaidToggle m={m} h={h} />
        </div>
        <dl className="flex flex-col gap-2">
          <Item label={t('members.panel.cardType')}>{cardLabel(m, profile)}</Item>
          <Item label={t('members.panel.cardNumber')}>
            {m.membershipCardNumber ? (
              <span className="font-mono">{m.membershipCardNumber}</span>
            ) : (
              <span className="text-warning">{t('members.row.noCardNumber')}</span>
            )}
          </Item>
          <Item label={t('members.panel.expiry')}>
            {m.expiryDate ? formatEventDate(m.expiryDate) : t('members.row.noExpiry')}
          </Item>
          <Item label={t('members.panel.validity')}>
            {t(m.cardValidityType === 'tessera_365' ? 'members.panel.validity365' : 'members.panel.validitySolar')}
          </Item>
        </dl>
      </Section>

      <Section title={t('members.panel.contacts')}>
        <dl className="flex flex-col gap-2">
          <Item label={t('members.panel.parent')}>{m.parentName || notSet()}</Item>
          {m.parentFiscalCode && (
            <Item label={t('members.panel.parentFiscalCode')}>
              <Copyable
                value={m.parentFiscalCode}
                label={t('members.panel.copyParentFiscalCode', { name: m.childName })}
                onCopy={() => h.onCopyText(m.parentFiscalCode, 'parentFiscalCode')}
              />
            </Item>
          )}
          <Item label={t('members.panel.email')}>
            {email ? (
              <Copyable
                value={email}
                label={t('members.panel.copyEmail', { name: m.childName })}
                onCopy={() => h.onCopyText(email, 'email')}
              />
            ) : (
              <span className="text-muted-foreground">{t('members.row.noEmail')}</span>
            )}
          </Item>
          {m.parentPhone && <Item label={t('members.panel.phone')}>{m.parentPhone}</Item>}
        </dl>
      </Section>

      <Section title={t('members.panel.form')}>
        <div className="flex flex-col items-start gap-2">
          <ConfirmationToggle m={m} h={h} />
          <ToggleChip
            on={isMemberFormEmailSent(m)}
            onLabel={t('members.row.formEmailSent')}
            offLabel={t('members.row.formEmailPending')}
            onIcon={MailCheck}
            offIcon={Mail}
            offTone="neutral"
            name={m.childName}
            onToggle={() => h.onToggleFormEmail(m)}
          />
          {m.signedFormSentAt && (
            <span className="text-sm text-muted-foreground">
              {t('members.panel.lastSent', { date: m.signedFormSentAt })}
            </span>
          )}
          <ToggleChip
            on={m.formSignedAndArchived}
            onLabel={t('members.row.formSigned')}
            offLabel={t('members.row.formUnsigned')}
            onIcon={Check}
            offIcon={FileSignature}
            name={m.childName}
            onToggle={() => h.onToggleFormSigned(m)}
          />
        </div>
        <dl className="flex flex-col gap-2">
          <Item label={t('members.panel.allergies')}>
            {m.allergies || m.notesConditions ? (
              <span className="flex flex-col gap-1">
                {m.allergies && <span className="break-words text-danger">{m.allergies}</span>}
                {m.notesConditions && <span className="break-words">{m.notesConditions}</span>}
              </span>
            ) : (
              <span className="text-muted-foreground">{t('members.panel.noAllergies')}</span>
            )}
          </Item>
          <Item label={t('members.panel.photo')}>
            {m.photoConsent ? (
              <StatusBadge tone="success" icon={Camera}>
                {t('members.panel.photoYes')}
              </StatusBadge>
            ) : (
              <StatusBadge tone="warning" icon={CameraOff}>
                {t('members.panel.photoNo')}
              </StatusBadge>
            )}
          </Item>
          <Item label={t('members.panel.voucher')}>
            <span className="inline-flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1">
                <Icon icon={CreditCard} />
                {formatCurrency(voucherCredit)}
              </span>
              {h.onOpenVouchers && (
                <Button id="btn-member-open-vouchers" size="sm" variant="ghost" onClick={() => h.onOpenVouchers?.(m)}>
                  {t('members.panel.openVouchers')}
                </Button>
              )}
            </span>
          </Item>
        </dl>
      </Section>
    </div>
  );
}

export interface MemberPanelProps {
  member: Member | null;
  voucherCredit?: number;
  profile: AssociationProfile;
  handlers: MemberPanelHandlers;
  onClose(): void;
}

export function MemberPanel({ member, voucherCredit, profile, handlers, onClose }: MemberPanelProps): JSX.Element {
  return (
    <SidePanel open={member !== null} title={member?.childName ?? ''} onClose={onClose}>
      {member && (
        <div className="flex flex-col gap-6">
          <MemberPanelBody member={member} voucherCredit={voucherCredit} profile={profile} handlers={handlers} />
          <div className="flex flex-wrap gap-2 border-t border-border pt-4">
            {memberPanelActions(member, handlers, onClose).map((a) => (
              <Button key={a.id} variant={a.variant} icon={a.icon} onClick={a.onSelect}>
                {a.label}
              </Button>
            ))}
          </div>
        </div>
      )}
    </SidePanel>
  );
}
