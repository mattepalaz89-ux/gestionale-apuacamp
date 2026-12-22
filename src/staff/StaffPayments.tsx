// Registro dei compensi (STA-08, STA-09): filtro per collaboratore, tabella su computer, lista sul telefono,
// 50 alla volta, «Quietanza» sulla riga.
import type { JSX } from 'react';
import { ChevronDown, FileText, Pencil, Wallet } from 'lucide-react';
import type { CashTransaction, StaffMember } from '../types';
import { Button, IconButton } from '../ui/Button';
import { staffPaymentKindOf } from '../utils/staff';
import { CONTROL_CLASS } from '../ui/Field';
import { EmptyState } from '../ui/EmptyState';
import { formatCurrency, t } from '../i18n';
import { formatIsoToDisplay } from '../utils/dates';

export const STAFF_PAYMENTS_PAGE_SIZE = 50;

const TH = 'px-4 py-3 text-left text-sm font-medium text-muted-foreground';
const TD = 'px-4 py-3 align-top text-sm';

function kindLabel(tx: CashTransaction): string {
  return tx.staffPaymentKind || tx.staffId ? t(`staff.kinds.${staffPaymentKindOf(tx)}`) : '';
}

function methodLabel(tx: CashTransaction): string {
  return tx.method === 'Bonifico' || tx.method === 'Paypal' || tx.method === 'POS' || tx.method === 'Contanti'
    ? t(`staff.methods.${tx.method}`)
    : String(tx.method || '');
}

export interface StaffPaymentsProps {
  rows: CashTransaction[];
  staff: StaffMember[];
  staffId: string;
  onStaffId(id: string): void;
  isDesktop: boolean;
  limit: number;
  onShowMore(): void;
  onQuietanza(tx: CashTransaction): void;
  /** Pacchetto E-3: apre il compenso nella scheda «Compenso» (solo quelli collegati a un collaboratore). */
  onEdit(tx: CashTransaction): void;
}

export function StaffPayments(p: StaffPaymentsProps): JSX.Element {
  const byId = new Map(p.staff.map((s) => [s.id, s.name]));
  const visible = p.rows.slice(0, p.limit);
  const quietanzaButton = (tx: CashTransaction) => (
    <Button
      variant="secondary"
      size={p.isDesktop ? 'sm' : 'md'}
      icon={FileText}
      aria-label={t('staff.payments.quietanzaFor', {
        date: formatIsoToDisplay(tx.date),
        name: (tx.staffId && byId.get(tx.staffId)) || tx.relatedMemberName || tx.description,
      })}
      onClick={() => p.onQuietanza(tx)}
    >
      {t('staff.payments.quietanza')}
    </Button>
  );
  const actions = (tx: CashTransaction) => (
    <span className="flex items-center gap-1">
      {quietanzaButton(tx)}
      {tx.staffId && (
        <IconButton
          icon={Pencil}
          label={t('staff.payments.edit', {
            date: formatIsoToDisplay(tx.date),
            name: byId.get(tx.staffId) || tx.relatedMemberName || tx.description,
          })}
          onClick={() => p.onEdit(tx)}
        />
      )}
    </span>
  );
  const linked = (tx: CashTransaction) =>
    tx.staffId && byId.get(tx.staffId) ? (
      <span className="text-muted-foreground">{t('staff.payments.linked', { name: byId.get(tx.staffId)! })}</span>
    ) : null;

  return (
    <section
      id="staff-payments-registry"
      data-testid="staff-payments"
      className="rounded-card border border-border bg-surface"
    >
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-border p-4">
        <h2 className="text-lg font-semibold">{t('staff.payments.title')}</h2>
        <div className="flex min-w-0 flex-col gap-1">
          <label htmlFor="select-staff-payments-filter" className="text-sm font-medium">
            {t('staff.payments.filter')}
          </label>
          <select
            id="select-staff-payments-filter"
            className={CONTROL_CLASS}
            value={p.staffId}
            onChange={(e) => p.onStaffId(e.target.value)}
          >
            <option value="ALL">{t('staff.payments.all')}</option>
            {p.staff.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </div>
      </div>
      {p.rows.length === 0 ? (
        <EmptyState icon={Wallet} title={t('staff.payments.empty')} description={t('staff.payments.emptyHint')} />
      ) : p.isDesktop ? (
        <div className="overflow-x-auto">
          <table className="w-full">
            <caption className="sr-only">{t('staff.payments.label')}</caption>
            <thead className="border-b border-border">
              <tr>
                <th scope="col" className={TH}>
                  {t('staff.payments.date')}
                </th>
                <th scope="col" className={TH}>
                  {t('staff.payments.who')}
                </th>
                <th scope="col" className={TH}>
                  {t('staff.payments.kind')}
                </th>
                <th scope="col" className={TH}>
                  {t('staff.payments.method')}
                </th>
                <th scope="col" className={`${TH} text-right`}>
                  {t('staff.payments.amount')}
                </th>
                <th scope="col" className={TH}>
                  <span className="sr-only">{t('staff.payments.actions')}</span>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {visible.map((tx) => (
                <tr key={tx.id} data-testid={`staff-payment-${tx.id}`}>
                  <td className={`${TD} tabular-nums`}>{formatIsoToDisplay(tx.date)}</td>
                  <td className={TD}>
                    <span className="flex flex-col gap-1">
                      <span>{tx.description}</span>
                      {linked(tx)}
                    </span>
                  </td>
                  <td className={TD}>{kindLabel(tx)}</td>
                  <td className={TD}>{methodLabel(tx)}</td>
                  <td className={`${TD} text-right font-medium tabular-nums`}>{formatCurrency(tx.expense || 0)}</td>
                  <td className={`${TD} whitespace-nowrap`}>{actions(tx)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <ul aria-label={t('staff.payments.label')} className="flex flex-col divide-y divide-border">
          {visible.map((tx) => (
            <li key={tx.id} data-testid={`staff-payment-${tx.id}`} className="flex flex-col gap-2 p-4">
              <div className="flex items-baseline justify-between gap-3">
                <span className="text-sm text-muted-foreground tabular-nums">{formatIsoToDisplay(tx.date)}</span>
                <span className="font-medium tabular-nums">{formatCurrency(tx.expense || 0)}</span>
              </div>
              <p className="text-sm">{tx.description}</p>
              <p className="text-sm text-muted-foreground">
                {[kindLabel(tx), methodLabel(tx)].filter(Boolean).join(' · ')}
              </p>
              <div>{actions(tx)}</div>
            </li>
          ))}
        </ul>
      )}
      {p.rows.length > visible.length && (
        <div className="border-t border-border p-4">
          <Button variant="secondary" icon={ChevronDown} onClick={p.onShowMore}>
            {t('staff.payments.showMore', {
              count: Math.min(STAFF_PAYMENTS_PAGE_SIZE, p.rows.length - visible.length),
            })}
          </Button>
        </div>
      )}
    </section>
  );
}
