// Pacchetto E-2: scheda del buono regalo (dati, usi, azioni) nel pannello laterale.
import type { JSX, ReactNode } from 'react';
import { Ban, Download, FileDown, Link2, MinusCircle, Trash2, type LucideIcon } from 'lucide-react';
import type { GiftVoucher, GiftVoucherUse } from '../types';
import { formatCurrency, t } from '../i18n';
import { IconButton, type ButtonVariant } from '../ui/Button';
import { formatIsoToDisplay } from '../utils/dates';
import { canRecordVoucherUse, voucherRemaining, voucherStatus } from './giftVouchers';
import { VoucherStatusBadge } from './GiftVoucherList';

function Item({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-1">
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd className="break-words">{children}</dd>
    </div>
  );
}

const useKind = (u: GiftVoucherUse) =>
  u.bookingId
    ? t('vouchers.panel.useBooking')
    : u.receiptId
      ? t('vouchers.panel.useReceipt')
      : t('vouchers.panel.useManual');

export interface GiftVoucherPanelBodyProps {
  voucher: GiftVoucher;
  today: string;
  /** Toglie un uso registrato a mano (quelli di iscrizioni e ricevute si tolgono da lì). */
  onRemoveUse(use: GiftVoucherUse): void;
}

export function GiftVoucherPanelBody({ voucher: v, today, onRemoveUse }: GiftVoucherPanelBodyProps): JSX.Element {
  const status = voucherStatus(v, today);
  const cancelled = status === 'annullato';
  return (
    <div className="flex flex-col gap-6" data-testid="voucher-panel">
      <div className="flex flex-wrap items-center gap-2">
        <VoucherStatusBadge voucher={v} today={today} />
        <span className="text-sm text-muted-foreground tabular-nums">{v.code}</span>
      </div>
      {cancelled && (
        <p role="status" className="rounded-card border border-border bg-surface-muted p-3 text-sm">
          {t('vouchers.panel.cancelled', {
            date: formatIsoToDisplay(v.cancelledAt || ''),
            reason: v.cancelReason || '—',
          })}
        </p>
      )}
      <dl className="grid gap-4 sm:grid-cols-2">
        <Item label={t('vouchers.panel.beneficiary')}>
          {v.beneficiaryMemberId ? v.beneficiaryName : t('vouchers.list.notMember', { name: v.beneficiaryName })}
        </Item>
        <Item label={t('vouchers.panel.remaining')}>
          <span className="font-semibold tabular-nums">{formatCurrency(voucherRemaining(v))}</span>
        </Item>
        <Item label={t('vouchers.panel.value')}>
          <span className="tabular-nums">{formatCurrency(v.amount)}</span>
        </Item>
        <Item label={t('vouchers.panel.issued')}>{formatIsoToDisplay(v.issueDate)}</Item>
        <Item label={t('vouchers.panel.expiry')}>
          {v.expiryDate ? formatIsoToDisplay(v.expiryDate) : t('vouchers.panel.noExpiry')}
        </Item>
        <Item label={t('vouchers.panel.buyer')}>{v.legacy ? t('vouchers.list.legacy') : v.buyerName || '—'}</Item>
        <Item label={t('vouchers.panel.method')}>{v.paymentMethod || '—'}</Item>
        <Item label={t('vouchers.panel.cash')}>
          {v.transactionId ? t('vouchers.panel.cashLinked') : t('vouchers.panel.cashNone')}
        </Item>
        {v.notes && <Item label={t('vouchers.panel.notes')}>{v.notes}</Item>}
      </dl>

      <section aria-labelledby="voucher-uses-title" className="flex flex-col gap-2">
        <h3 id="voucher-uses-title" className="text-base font-semibold">
          {t('vouchers.panel.uses')}
        </h3>
        {v.uses.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t('vouchers.panel.noUses')}</p>
        ) : (
          <ul className="divide-y divide-border rounded-card border border-border" data-testid="voucher-uses">
            {v.uses.map((u) => {
              const manual = !u.bookingId && !u.receiptId;
              return (
                <li key={u.id} className="flex items-center gap-3 px-3 py-2">
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="break-words">{u.description}</span>
                    <span className="text-sm text-muted-foreground tabular-nums">
                      {formatIsoToDisplay(u.date)} · {useKind(u)}
                    </span>
                  </span>
                  <span className="font-medium tabular-nums">{formatCurrency(u.amount)}</span>
                  {manual && !cancelled && (
                    <IconButton
                      icon={Trash2}
                      size="sm"
                      label={t('vouchers.panel.removeUse', {
                        date: formatIsoToDisplay(u.date),
                        amount: formatCurrency(u.amount),
                      })}
                      onClick={() => onRemoveUse(u)}
                    />
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}

export interface GiftVoucherActionHandlers {
  onUse(): void;
  onLink(): void;
  onCancel(): void;
  onDownloadPng(): void;
  onDownloadPdf(): void;
}

export interface GiftVoucherAction {
  id: 'use' | 'link' | 'png' | 'pdf' | 'cancel';
  domId: string;
  label: string;
  icon: LucideIcon;
  variant: ButtonVariant;
  onSelect(): void;
}

/** Azioni della scheda secondo lo stato: uso solo se si può usare, collegamento solo se in sospeso. */
export function giftVoucherActions(v: GiftVoucher, today: string, h: GiftVoucherActionHandlers): GiftVoucherAction[] {
  const status = voucherStatus(v, today);
  const out: GiftVoucherAction[] = [];
  if (canRecordVoucherUse(v, today)) {
    out.push({
      id: 'use',
      domId: 'btn-voucher-use',
      label: t('vouchers.panel.actions.use'),
      icon: MinusCircle,
      variant: 'primary',
      onSelect: h.onUse,
    });
  }
  if (status === 'in_sospeso') {
    out.push({
      id: 'link',
      domId: 'btn-voucher-link',
      label: t('vouchers.panel.actions.link'),
      icon: Link2,
      variant: 'secondary',
      onSelect: h.onLink,
    });
  }
  out.push(
    {
      id: 'png',
      domId: 'btn-voucher-png',
      label: t('vouchers.panel.actions.png'),
      icon: Download,
      variant: 'secondary',
      onSelect: h.onDownloadPng,
    },
    {
      id: 'pdf',
      domId: 'btn-voucher-pdf',
      label: t('vouchers.panel.actions.pdf'),
      icon: FileDown,
      variant: 'secondary',
      onSelect: h.onDownloadPdf,
    },
  );
  if (status !== 'annullato') {
    out.push({
      id: 'cancel',
      domId: 'btn-voucher-cancel',
      label: t('vouchers.panel.actions.cancel'),
      icon: Ban,
      variant: 'ghost',
      onSelect: h.onCancel,
    });
  }
  return out;
}
