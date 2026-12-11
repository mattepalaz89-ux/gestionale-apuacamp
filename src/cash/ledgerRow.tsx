// Pezzi comuni a tabella e lista dei movimenti (redesign 2b-2c, scelte 18 e 19).
import type { JSX } from 'react';
import {
  AlertTriangle,
  CalendarDays,
  ExternalLink,
  Paperclip,
  Pencil,
  Printer,
  Repeat,
  Trash2,
  User,
} from 'lucide-react';
import { Icon } from '../ui/Icon';
import type { MoreMenuItem } from '../ui/MoreMenu';
import { StatusBadge } from '../ui/StatusBadge';
import { formatCurrency, t } from '../i18n';
import type { CashTransaction } from '../types';

export interface LedgerRowHandlers {
  onEdit(tx: CashTransaction): void;
  /** Apre la modifica con "Altri dettagli" aperto, sul campo Evento. */
  onAssociateEvent(tx: CashTransaction): void;
  onReceipt(tx: CashTransaction): void;
  onUploadInvoice(tx: CashTransaction): void;
  onDelete(tx: CashTransaction): void;
}

export interface LedgerRowsProps {
  rows: CashTransaction[];
  selected: ReadonlySet<string>;
  onToggleRow(id: string): void;
  /** Nome di ogni evento, per l'etichetta "Evento: …". */
  eventNames: ReadonlyMap<string, string>;
  duplicateIds: ReadonlySet<string>;
  onOpenDuplicates?(): void;
  handlers: LedgerRowHandlers;
}

export const isIncome = (tx: CashTransaction): boolean => (tx.income ?? 0) > 0;

/** Azioni della riga nel menu "Altre azioni per {causale}"; sul telefono anche "Modifica", in cima. */
export function ledgerMenuItems(
  tx: CashTransaction,
  handlers: LedgerRowHandlers,
  options: { withEdit: boolean; hasEvents: boolean },
): MoreMenuItem[] {
  const items: MoreMenuItem[] = [];
  if (options.withEdit) {
    items.push({ id: 'edit', label: t('cash.ledger.edit'), icon: Pencil, onSelect: () => handlers.onEdit(tx) });
  }
  if (isIncome(tx)) {
    items.push({
      id: 'receipt',
      label: t('cash.ledger.actions.receipt'),
      icon: Printer,
      onSelect: () => handlers.onReceipt(tx),
    });
  }
  if (options.hasEvents) {
    items.push({
      id: 'event',
      label: t('cash.ledger.actions.event'),
      icon: CalendarDays,
      onSelect: () => handlers.onAssociateEvent(tx),
    });
  }
  items.push(
    {
      id: 'upload',
      label: t('cash.ledger.actions.upload'),
      icon: Paperclip,
      onSelect: () => handlers.onUploadInvoice(tx),
    },
    {
      id: 'delete',
      label: t('cash.ledger.actions.delete'),
      icon: Trash2,
      tone: 'danger',
      onSelect: () => handlers.onDelete(tx),
    },
  );
  return items;
}

/** "+120,00 €" per le entrate, "−16,00 €" per le uscite. */
export function SignedAmount({ tx }: { tx: CashTransaction }): JSX.Element {
  if (isIncome(tx)) {
    return <span className="font-semibold text-success tabular-nums">{`+${formatCurrency(tx.income ?? 0)}`}</span>;
  }
  const expense = tx.expense ?? 0;
  return (
    <span className="font-semibold text-foreground tabular-nums">
      {expense > 0 ? `−${formatCurrency(expense)}` : formatCurrency(0)}
    </span>
  );
}

/** Etichette sotto la causale: rata ricorrente, possibile doppio, evento, persona, giustificativo. */
export function RowLabels({
  tx,
  eventNames,
  duplicate,
  onOpenDuplicates,
}: {
  tx: CashTransaction;
  eventNames: ReadonlyMap<string, string>;
  duplicate: boolean;
  onOpenDuplicates?(): void;
}): JSX.Element | null {
  const eventName = tx.relatedEventId ? eventNames.get(tx.relatedEventId) : undefined;
  const hasAny = Boolean(tx.recurringPlanId || duplicate || eventName || tx.relatedMemberName || tx.invoiceArchivedUrl);
  if (!hasAny) return null;
  return (
    <span className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground">
      {tx.recurringPlanId && (
        <StatusBadge tone="neutral" icon={Repeat}>
          {tx.recurringInstallmentNumber
            ? t('cash.ledger.recurringN', { n: String(tx.recurringInstallmentNumber) })
            : t('cash.ledger.recurring')}
        </StatusBadge>
      )}
      {duplicate &&
        (onOpenDuplicates ? (
          <button
            type="button"
            title={t('cash.ledger.duplicateHint')}
            onClick={onOpenDuplicates}
            className="inline-flex min-h-6 items-center gap-1 rounded-control bg-warning-soft px-2 text-sm font-medium text-warning hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
          >
            <Icon icon={AlertTriangle} />
            {t('cash.ledger.duplicate')}
          </button>
        ) : (
          <StatusBadge tone="warning">{t('cash.ledger.duplicate')}</StatusBadge>
        ))}
      {eventName && (
        <span className="inline-flex items-center gap-1">
          <Icon icon={CalendarDays} />
          {t('cash.ledger.event', { name: eventName })}
        </span>
      )}
      {tx.relatedMemberName && (
        <span className="inline-flex items-center gap-1">
          <Icon icon={User} />
          {tx.relatedMemberName}
        </span>
      )}
      {tx.invoiceArchivedUrl && (
        <a
          href={tx.invoiceArchivedUrl}
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-1 rounded-control text-primary underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
        >
          <Icon icon={Paperclip} />
          {t('cash.ledger.invoice')}
          <Icon icon={ExternalLink} />
        </a>
      )}
    </span>
  );
}

/** Casella di selezione di una riga, dentro la sua etichetta (area toccabile di 44 px). */
export function RowCheckbox({
  tx,
  checked,
  onToggle,
}: {
  tx: CashTransaction;
  checked: boolean;
  onToggle(): void;
}): JSX.Element {
  return (
    <label className="flex size-11 shrink-0 cursor-pointer items-center justify-center">
      <input
        type="checkbox"
        aria-label={t('cash.ledger.selectRow', { name: tx.description })}
        className="size-5 accent-primary"
        checked={checked}
        onChange={onToggle}
      />
    </label>
  );
}
