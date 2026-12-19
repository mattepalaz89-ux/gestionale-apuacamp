// Pacchetto E-2: riepilogo ed elenco dei buoni regalo (una riga per buono, si apre la scheda).
import type { JSX } from 'react';
import { ChevronRight, Gift, Plus, SearchX, X } from 'lucide-react';
import type { GiftVoucher, GiftVoucherStatus } from '../types';
import { formatCurrency, t, tPlural } from '../i18n';
import { Button } from '../ui/Button';
import { EmptyState } from '../ui/EmptyState';
import { Icon } from '../ui/Icon';
import { StatusBadge, type StatusTone } from '../ui/StatusBadge';
import { formatIsoToDisplay } from '../utils/dates';
import { voucherRemaining, voucherStatus, voucherTotals } from './giftVouchers';

export const VOUCHER_STATUS_TONE: Record<GiftVoucherStatus, StatusTone> = {
  attivo: 'success',
  in_sospeso: 'warning',
  usato: 'neutral',
  scaduto: 'danger',
  annullato: 'neutral',
};

export function VoucherStatusBadge({ voucher, today }: { voucher: GiftVoucher; today: string }): JSX.Element {
  const status = voucherStatus(voucher, today);
  return <StatusBadge tone={VOUCHER_STATUS_TONE[status]}>{t(`vouchers.status.${status}`)}</StatusBadge>;
}

export function VouchersSummary({ vouchers, today }: { vouchers: GiftVoucher[]; today: string }): JSX.Element {
  const totals = voucherTotals(vouchers, today);
  const parts = [
    tPlural('vouchers.summary.open', totals.open),
    t('vouchers.summary.amount', { amount: formatCurrency(totals.openAmount) }),
  ];
  if (totals.pending > 0) parts.push(tPlural('vouchers.summary.pending', totals.pending));
  return (
    <p className="text-sm text-muted-foreground tabular-nums" data-testid="vouchers-summary">
      {parts.join(' · ')}
    </p>
  );
}

export interface GiftVoucherListProps {
  rows: GiftVoucher[];
  /** Tutti i buoni (per distinguere «nessun buono» da «nessun buono con questi filtri»). */
  total: number;
  today: string;
  onOpen(voucher: GiftVoucher): void;
  onClearFilters(): void;
  onNew(): void;
}

export function GiftVoucherList({
  rows,
  total,
  today,
  onOpen,
  onClearFilters,
  onNew,
}: GiftVoucherListProps): JSX.Element {
  if (total === 0) {
    return (
      <EmptyState
        icon={Gift}
        title={t('vouchers.empty.title')}
        description={t('vouchers.empty.description')}
        action={
          <Button icon={Plus} onClick={onNew}>
            {t('vouchers.header.new')}
          </Button>
        }
      />
    );
  }
  if (rows.length === 0) {
    return (
      <EmptyState
        icon={SearchX}
        title={t('vouchers.emptyFiltered.title')}
        description={t('vouchers.emptyFiltered.description')}
        action={
          <Button variant="secondary" icon={X} onClick={onClearFilters}>
            {t('vouchers.filters.clear')}
          </Button>
        }
      />
    );
  }
  return (
    <ul className="divide-y divide-border" data-testid="vouchers-list">
      {rows.map((v) => {
        const status = voucherStatus(v, today);
        const who = v.beneficiaryMemberId
          ? v.beneficiaryName
          : t('vouchers.list.notMember', { name: v.beneficiaryName });
        const details = [
          t('vouchers.list.remaining', {
            amount: formatCurrency(voucherRemaining(v)),
            total: formatCurrency(v.amount),
          }),
          v.expiryDate ? t('vouchers.list.expires', { date: formatIsoToDisplay(v.expiryDate) }) : '',
          v.legacy ? t('vouchers.list.legacy') : v.buyerName ? t('vouchers.list.from', { name: v.buyerName }) : '',
        ].filter(Boolean);
        return (
          <li key={v.id}>
            <button
              type="button"
              id={`btn-voucher-open-${v.id}`}
              aria-label={t('vouchers.list.open', { code: v.code })}
              onClick={() => onOpen(v)}
              className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
            >
              <span className="flex min-w-0 flex-1 flex-col gap-1">
                <span className="flex flex-wrap items-center gap-2">
                  <span className="font-medium tabular-nums">{v.code}</span>
                  <span className="min-w-0 break-words">{who}</span>
                  <StatusBadge tone={VOUCHER_STATUS_TONE[status]}>{t(`vouchers.status.${status}`)}</StatusBadge>
                </span>
                <span className="text-sm text-muted-foreground tabular-nums">{details.join(' · ')}</span>
              </span>
              <Icon icon={ChevronRight} />
            </button>
          </li>
        );
      })}
    </ul>
  );
}
