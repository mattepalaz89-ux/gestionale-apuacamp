// Schede dei collaboratori (STA-06, STA-07): soglia INPS con barra, nostra ASD, altre ASD, rimborsi,
// ultimo pagamento; menu con compenso, pagamenti, modifica, elimina.
import type { JSX } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Link2,
  ListFilter,
  Pencil,
  Trash2,
  UserCheck,
  Wallet,
  type LucideIcon,
} from 'lucide-react';
import { EmptyState } from '../ui/EmptyState';
import { MoreMenu, type MoreMenuItem } from '../ui/MoreMenu';
import { StatusBadge, type StatusTone } from '../ui/StatusBadge';
import { formatCurrency, t, tPlural } from '../i18n';
import { formatIsoToDisplay } from '../utils/dates';
import type { StaffAnnualSummary, StaffThresholdStatus } from '../utils/staff';

export const THRESHOLD_STATUS: Record<StaffThresholdStatus, { tone: StatusTone; icon: LucideIcon }> = {
  ok: { tone: 'success', icon: CheckCircle2 },
  warning_inps: { tone: 'warning', icon: AlertTriangle },
  exceeded_inps: { tone: 'danger', icon: AlertTriangle },
  exceeded_irpef: { tone: 'danger', icon: AlertTriangle },
};

export interface StaffCardHandlers {
  onPay(s: StaffAnnualSummary): void;
  onShowPayments(s: StaffAnnualSummary): void;
  onEdit(s: StaffAnnualSummary): void;
  onDelete(s: StaffAnnualSummary): void;
}

/** `linked`: il collaboratore è collegato a un socio che c'è ancora (pacchetto E-4). */
export function staffCardMenuItems(s: StaffAnnualSummary, h: StaffCardHandlers, linked = true): MoreMenuItem[] {
  const link: MoreMenuItem[] = linked
    ? []
    : [
        {
          id: 'link',
          domId: `btn-staff-link-${s.member.id}`,
          label: t('staff.cards.link'),
          icon: Link2,
          onSelect: () => h.onEdit(s),
        },
      ];
  return [
    { id: 'pay', label: t('staff.cards.pay'), icon: Wallet, onSelect: () => h.onPay(s) },
    { id: 'show', label: t('staff.cards.show'), icon: ListFilter, onSelect: () => h.onShowPayments(s) },
    {
      id: 'edit',
      domId: `btn-staff-edit-${s.member.id}`,
      label: t('staff.cards.edit'),
      icon: Pencil,
      onSelect: () => h.onEdit(s),
    },
    ...link,
    {
      id: 'delete',
      domId: `btn-staff-delete-${s.member.id}`,
      label: t('staff.cards.delete'),
      icon: Trash2,
      tone: 'danger',
      onSelect: () => h.onDelete(s),
    },
  ];
}

function Amount({ label, value }: { label: string; value: number }) {
  return (
    <div className="flex flex-col">
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd className="font-medium tabular-nums">{formatCurrency(value)}</dd>
    </div>
  );
}

function StaffCard({ s, h, card }: { s: StaffAnnualSummary; h: StaffCardHandlers; card: string | undefined }) {
  const status = THRESHOLD_STATUS[s.thresholdStatus];
  const percent = Math.max(0, Math.min(100, s.inpsProgressPercent));
  const barTone = status.tone === 'success' ? 'bg-primary' : status.tone === 'warning' ? 'bg-warning' : 'bg-danger';
  const label = t('staff.cards.threshold', {
    total: formatCurrency(s.cumulativeAnnualCompensation),
    limit: formatCurrency(s.inpsExemptionLimit),
  });
  return (
    <li
      data-testid={`staff-card-${s.member.id}`}
      className="flex min-w-0 flex-col gap-4 rounded-card border border-border bg-surface p-4"
    >
      <div className="flex items-start gap-3">
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <h3 className="font-semibold">{s.member.name}</h3>
          <p className="text-sm text-muted-foreground">
            {[
              s.member.role,
              s.member.fiscalCode && `C.F. ${s.member.fiscalCode}`,
              card !== undefined && (card ? t('staff.cards.card', { number: card }) : t('staff.cards.member')),
            ]
              .filter(Boolean)
              .join(' · ')}
          </p>
        </div>
        <MoreMenu
          iconOnly
          label={t('staff.cards.more', { name: s.member.name })}
          items={staffCardMenuItems(s, h, card !== undefined)}
        />
      </div>
      <div className="flex flex-col gap-2">
        <StatusBadge tone={status.tone} icon={status.icon}>
          {t(`staff.status.${s.thresholdStatus}`)}
        </StatusBadge>
        <p className="text-sm tabular-nums">{label}</p>
        <div
          role="progressbar"
          aria-label={label}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={percent}
          className="h-2 w-full overflow-hidden rounded-control bg-surface-muted"
        >
          <div className={`h-full ${barTone}`} style={{ width: `${percent}%` }} />
        </div>
      </div>
      <dl className="grid grid-cols-2 gap-3">
        <Amount label={t('staff.cards.asd', { year: s.year })} value={s.asdCompensation} />
        <Amount label={t('staff.cards.other', { year: s.year })} value={s.otherAssociationsCompensation} />
        <Amount label={t('staff.cards.vat')} value={s.asdVatInvoices} />
        <Amount label={t('staff.cards.reimbursements')} value={s.asdReimbursements} />
      </dl>
      <p className="text-sm text-muted-foreground">
        {s.paymentCount > 0 && s.lastPaymentDate !== '-'
          ? `${t('staff.cards.last', { date: formatIsoToDisplay(s.lastPaymentDate) })} · ${tPlural('staff.cards.payments', s.paymentCount)}`
          : t('staff.cards.none')}
      </p>
    </li>
  );
}

export function StaffCards({
  summaries,
  handlers,
  linkedCards = {},
}: {
  summaries: StaffAnnualSummary[];
  handlers: StaffCardHandlers;
  /** Pacchetto E-4: per ogni collaboratore collegato a un socio, il numero di tessera ('' se manca). */
  linkedCards?: Record<string, string>;
}): JSX.Element {
  if (summaries.length === 0) {
    return <EmptyState icon={UserCheck} title={t('staff.cards.empty')} description={t('staff.cards.emptyHint')} />;
  }
  return (
    <ul aria-label={t('staff.cards.label')} className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
      {summaries.map((s) => (
        <StaffCard key={s.member.id} s={s} h={handlers} card={linkedCards[s.member.id]} />
      ))}
    </ul>
  );
}
