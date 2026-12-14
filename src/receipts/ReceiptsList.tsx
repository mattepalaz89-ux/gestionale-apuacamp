// Registro delle ricevute (RCF-01, 06, 07): tabella su computer, lista sul telefono, 50 alla volta.
import type { JSX } from 'react';
import { Ban, ChevronDown, ExternalLink, FileText, Mail, Plus, Receipt, X } from 'lucide-react';
import { Button } from '../ui/Button';
import { EmptyState } from '../ui/EmptyState';
import { MoreMenu, type MoreMenuItem } from '../ui/MoreMenu';
import { StatusBadge } from '../ui/StatusBadge';
import { formatCurrency, t } from '../i18n';
import type { IssuedReceipt } from '../types';
import { formatEventDate } from '../events/format';

export const RECEIPTS_PAGE_SIZE = 50;

export interface ReceiptRowHandlers {
  onReopen(r: IssuedReceipt): void;
  onResend(r: IssuedReceipt): void;
  onCancel(r: IssuedReceipt): void;
}

export interface ReceiptsListProps {
  rows: IssuedReceipt[];
  /** Ricevute in tutto (prima dei filtri): 0 = registro vuoto. */
  total: number;
  isDesktop: boolean;
  limit: number;
  onShowMore(): void;
  handlers: ReceiptRowHandlers;
  onClearFilters(): void;
  onNewReceipt(): void;
}

export function receiptRowMenuItems(r: IssuedReceipt, h: ReceiptRowHandlers): MoreMenuItem[] {
  const items: MoreMenuItem[] = [
    { id: 'resend', label: t('receipts.row.resend'), icon: Mail, onSelect: () => h.onResend(r) },
  ];
  if (r.driveUrl) {
    const url = r.driveUrl;
    items.push({
      id: 'drive',
      label: t('receipts.row.drive'),
      icon: ExternalLink,
      onSelect: () => window.open(url, '_blank', 'noopener,noreferrer'),
    });
  }
  if (r.status !== 'annullata') {
    items.push({
      id: 'cancel',
      label: t('receipts.row.cancel'),
      icon: Ban,
      tone: 'danger',
      onSelect: () => h.onCancel(r),
    });
  }
  return items;
}

function Status({ r }: { r: IssuedReceipt }) {
  return r.status === 'annullata' ? (
    <span className="flex flex-col gap-1">
      <StatusBadge tone="danger" icon={Ban}>
        {t('receipts.status.annullata')}
      </StatusBadge>
      {r.cancelReason && (
        <span className="break-words text-sm text-muted-foreground">
          {t('receipts.row.reason', { reason: r.cancelReason })}
        </span>
      )}
    </span>
  ) : (
    <StatusBadge tone="success">{t('receipts.status.emessa')}</StatusBadge>
  );
}

function Who({ r }: { r: IssuedReceipt }) {
  return (
    <span className="flex flex-col gap-1">
      <span className="break-words font-semibold text-foreground">{r.payerName}</span>
      {r.payerFiscalCode && (
        <span className="text-sm text-muted-foreground">
          {t('receipts.row.fiscalCode', { code: r.payerFiscalCode })}
        </span>
      )}
      {r.participantName && r.participantName !== r.payerName && (
        <span className="break-words text-sm text-muted-foreground">
          {t('receipts.row.participant', { name: r.participantName })}
        </span>
      )}
    </span>
  );
}

function ReceiptNumber({ r }: { r: IssuedReceipt }) {
  return (
    <span className={`font-semibold tabular-nums ${r.status === 'annullata' ? 'line-through' : ''}`}>{r.number}</span>
  );
}

function ReopenButton({ r, h }: { r: IssuedReceipt; h: ReceiptRowHandlers }) {
  return (
    <Button
      variant="secondary"
      size="sm"
      icon={FileText}
      aria-label={t('receipts.row.reopenFor', { number: r.number })}
      onClick={() => h.onReopen(r)}
    >
      {t('receipts.row.reopen')}
    </Button>
  );
}

const TH = 'px-3 py-2 text-left font-medium text-muted-foreground whitespace-nowrap';
const TD = 'px-3 py-2 align-top';

function ReceiptsTable({ rows, handlers }: { rows: IssuedReceipt[]; handlers: ReceiptRowHandlers }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full border-collapse text-sm">
        <thead>
          <tr className="border-b border-border bg-surface-muted">
            <th scope="col" className={TH}>
              {t('receipts.columns.number')}
            </th>
            <th scope="col" className={TH}>
              {t('receipts.columns.date')}
            </th>
            <th scope="col" className={TH}>
              {t('receipts.columns.payer')}
            </th>
            <th scope="col" className={TH}>
              {t('receipts.columns.description')}
            </th>
            <th scope="col" className={`${TH} text-right`}>
              {t('receipts.columns.amount')}
            </th>
            <th scope="col" className={TH}>
              {t('receipts.columns.status')}
            </th>
            <th scope="col" className={TH}>
              <span className="sr-only">{t('receipts.columns.actions')}</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id} data-testid={`receipt-row-${r.id}`} className="border-b border-border last:border-b-0">
              <td className={`${TD} whitespace-nowrap`}>
                <ReceiptNumber r={r} />
              </td>
              <td className={`${TD} whitespace-nowrap tabular-nums`}>{formatEventDate(r.issueDate)}</td>
              <td className={`${TD} min-w-48`}>
                <Who r={r} />
              </td>
              <td className={`${TD} min-w-48`}>
                <span className="flex flex-col gap-1">
                  <span className="break-words">{r.description}</span>
                  <span className="text-sm text-muted-foreground">
                    {t('receipts.row.method', { method: r.paymentMethod })}
                  </span>
                </span>
              </td>
              <td className={`${TD} whitespace-nowrap text-right font-semibold tabular-nums`}>
                {formatCurrency(r.amount)}
              </td>
              <td className={TD}>
                <Status r={r} />
              </td>
              <td className={`${TD} whitespace-nowrap`}>
                <span className="flex items-center justify-end gap-1">
                  <ReopenButton r={r} h={handlers} />
                  <MoreMenu
                    iconOnly
                    size="sm"
                    label={t('receipts.row.moreFor', { number: r.number })}
                    items={receiptRowMenuItems(r, handlers)}
                  />
                </span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function ReceiptsPhoneList({ rows, handlers }: { rows: IssuedReceipt[]; handlers: ReceiptRowHandlers }) {
  return (
    <ul className="divide-y divide-border">
      {rows.map((r) => (
        <li key={r.id} data-testid={`receipt-row-${r.id}`} className="flex items-start gap-2 py-3 pl-4 pr-2">
          <div className="flex min-w-0 flex-1 flex-col gap-2">
            <span className="flex flex-wrap items-baseline justify-between gap-2">
              <span className="flex items-baseline gap-2">
                <ReceiptNumber r={r} />
                <span className="text-sm text-muted-foreground tabular-nums">{formatEventDate(r.issueDate)}</span>
              </span>
              <span className="font-semibold tabular-nums">{formatCurrency(r.amount)}</span>
            </span>
            <Who r={r} />
            <span className="break-words text-sm text-muted-foreground">{r.description}</span>
            <span className="flex flex-wrap items-center gap-2">
              <Status r={r} />
              <ReopenButton r={r} h={handlers} />
            </span>
          </div>
          <MoreMenu
            iconOnly
            label={t('receipts.row.moreFor', { number: r.number })}
            items={receiptRowMenuItems(r, handlers)}
          />
        </li>
      ))}
    </ul>
  );
}

export function ReceiptsList(props: ReceiptsListProps): JSX.Element {
  const { rows, total, isDesktop, limit, handlers } = props;
  if (rows.length === 0) {
    return total === 0 ? (
      <EmptyState
        icon={Receipt}
        title={t('receipts.empty.title')}
        description={t('receipts.empty.description')}
        action={
          <Button icon={Plus} onClick={props.onNewReceipt}>
            {t('receipts.header.newReceipt')}
          </Button>
        }
      />
    ) : (
      <EmptyState
        icon={Receipt}
        title={t('receipts.emptyFiltered.title')}
        description={t('receipts.emptyFiltered.description')}
        action={
          <Button variant="secondary" icon={X} onClick={props.onClearFilters}>
            {t('receipts.filters.clear')}
          </Button>
        }
      />
    );
  }
  const shown = rows.slice(0, limit);
  const remaining = rows.length - shown.length;
  return (
    <>
      {isDesktop ? (
        <ReceiptsTable rows={shown} handlers={handlers} />
      ) : (
        <ReceiptsPhoneList rows={shown} handlers={handlers} />
      )}
      {remaining > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border px-4 py-3">
          <p className="text-sm text-muted-foreground tabular-nums">
            {t('receipts.shown', { shown: shown.length, total: rows.length })}
          </p>
          <Button variant="secondary" icon={ChevronDown} onClick={props.onShowMore}>
            {t('receipts.showMore', { count: Math.min(remaining, RECEIPTS_PAGE_SIZE) })}
          </Button>
        </div>
      )}
    </>
  );
}
