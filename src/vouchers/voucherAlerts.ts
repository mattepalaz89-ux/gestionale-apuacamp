// Pacchetto E-2: avvisi in «Oggi» per i buoni regalo (credito che scade, buoni in sospeso da tempo).
import type { GiftVoucher, NotificationItem } from '../types';
import { formatCurrency, t } from '../i18n';
import { formatIsoToDisplay } from '../utils/dates';
import { voucherRemaining, voucherStatus } from './giftVouchers';

const EXPIRY_WINDOW_DAYS = 30;
const PENDING_AFTER_DAYS = 60;

const dayNumber = (iso: string): number => {
  const [y, m, d] = iso.split('-').map(Number);
  return Date.UTC(y, (m || 1) - 1, d || 1) / 86_400_000;
};

export function voucherNotifications(vouchers: GiftVoucher[], today: string): NotificationItem[] {
  const out: NotificationItem[] = [];
  for (const v of vouchers) {
    const status = voucherStatus(v, today);
    if (status === 'annullato' || status === 'usato') continue;
    const remaining = formatCurrency(voucherRemaining(v));
    if (v.expiryDate) {
      const days = dayNumber(v.expiryDate) - dayNumber(today);
      if (days <= EXPIRY_WINDOW_DAYS && days >= -EXPIRY_WINDOW_DAYS) {
        const params = {
          code: v.code,
          name: v.beneficiaryName,
          amount: remaining,
          date: formatIsoToDisplay(v.expiryDate),
        };
        out.push({
          id: `notif-voucher-expiry-${v.id}`,
          type: 'warning',
          category: 'pagamenti',
          title: t(days < 0 ? 'vouchers.alerts.expiredTitle' : 'vouchers.alerts.expiryTitle', params),
          description: t(days < 0 ? 'vouchers.alerts.expiredText' : 'vouchers.alerts.expiryText', params),
          date: formatIsoToDisplay(v.expiryDate),
        });
        continue;
      }
    }
    if (status === 'in_sospeso' && dayNumber(today) - dayNumber(v.issueDate) > PENDING_AFTER_DAYS) {
      out.push({
        id: `notif-voucher-pending-${v.id}`,
        type: 'info',
        category: 'pagamenti',
        title: t('vouchers.alerts.pendingTitle', { code: v.code }),
        description: t('vouchers.alerts.pendingText', {
          name: v.beneficiaryName,
          amount: remaining,
          date: formatIsoToDisplay(v.issueDate),
        }),
        date: formatIsoToDisplay(v.issueDate),
      });
    }
  }
  return out;
}
