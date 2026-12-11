// Movimenti su computer (redesign 2b-2c, scelta 18): tabella con le intestazioni che ordinano.
import type { JSX } from 'react';
import { ArrowDown, ArrowUp, ArrowUpDown, Pencil } from 'lucide-react';
import { Button } from '../ui/Button';
import { Icon } from '../ui/Icon';
import { MoreMenu } from '../ui/MoreMenu';
import { t, type MessageKey } from '../i18n';
import type { CashSortField } from '../utils/finance';
import { formatTxDate, nextSort, type LedgerSort } from './ledger';
import { RowCheckbox, RowLabels, SignedAmount, ledgerMenuItems, type LedgerRowsProps } from './ledgerRow';
import { categoryName, methodName } from './transactionForm';

export interface LedgerTableProps extends LedgerRowsProps {
  sort: LedgerSort;
  onSortChange(s: LedgerSort): void;
  allSelected: boolean;
  onToggleAllShown(): void;
  hasEvents: boolean;
}

const COLUMNS: { field: CashSortField; label: MessageKey; numeric?: boolean }[] = [
  { field: 'date', label: 'cash.ledger.columns.date' },
  { field: 'category', label: 'cash.ledger.columns.category' },
  { field: 'description', label: 'cash.ledger.columns.description' },
  { field: 'method', label: 'cash.ledger.columns.method' },
  { field: 'income', label: 'cash.ledger.columns.income', numeric: true },
  { field: 'expense', label: 'cash.ledger.columns.expense', numeric: true },
];

const TH = 'px-3 py-2 text-left font-medium text-muted-foreground whitespace-nowrap';
const TD = 'px-3 py-2 align-top';
// Le azioni restano visibili sul bordo destro anche quando la tabella scorre.
const STICKY = 'sticky right-0 border-l border-border';

export function LedgerTable(props: LedgerTableProps): JSX.Element {
  const { rows, sort, selected, handlers } = props;
  return (
    <div className="overflow-x-auto">
      <table className="w-full border-collapse text-sm">
        <thead>
          <tr className="border-b border-border bg-surface-muted">
            <th scope="col" className="w-12 px-1 py-1">
              <label className="flex size-11 cursor-pointer items-center justify-center">
                <input
                  id="checkbox-cashflow-select-all"
                  type="checkbox"
                  aria-label={t('cash.ledger.selectAll')}
                  className="size-5 accent-primary"
                  checked={props.allSelected}
                  onChange={props.onToggleAllShown}
                />
              </label>
            </th>
            {COLUMNS.map((col) => {
              const active = sort.field === col.field;
              const ariaSort = active ? (sort.dir === 'asc' ? 'ascending' : 'descending') : undefined;
              return (
                <th
                  key={col.field}
                  scope="col"
                  aria-sort={ariaSort}
                  className={`${TH} ${col.numeric ? 'text-right' : ''}`}
                >
                  <button
                    type="button"
                    onClick={() => props.onSortChange(nextSort(col.field, sort))}
                    className={
                      'inline-flex min-h-9 items-center gap-1 rounded-control font-medium hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus ' +
                      (active ? 'text-foreground' : '')
                    }
                  >
                    {t(col.label)}
                    <Icon icon={!active ? ArrowUpDown : sort.dir === 'asc' ? ArrowUp : ArrowDown} />
                  </button>
                </th>
              );
            })}
            <th scope="col" className={`${TH} ${STICKY} bg-surface-muted`}>
              <span className="sr-only">{t('cash.ledger.columns.actions')}</span>
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {rows.map((tx) => {
            const isSelected = selected.has(tx.id);
            return (
              <tr key={tx.id} className={isSelected ? 'bg-primary-soft' : undefined}>
                <td className="px-1 py-1 align-top">
                  <RowCheckbox tx={tx} checked={isSelected} onToggle={() => props.onToggleRow(tx.id)} />
                </td>
                <td className={`${TD} whitespace-nowrap tabular-nums`}>{formatTxDate(tx.date)}</td>
                <td className={TD}>{categoryName(tx.category)}</td>
                <td className={TD}>
                  <span className="block font-medium text-foreground">{tx.description}</span>
                  <RowLabels
                    tx={tx}
                    eventNames={props.eventNames}
                    duplicate={props.duplicateIds.has(tx.id)}
                    onOpenDuplicates={props.onOpenDuplicates}
                  />
                </td>
                <td className={TD}>{methodName(tx.method)}</td>
                <td className={`${TD} whitespace-nowrap text-right`}>
                  {(tx.income ?? 0) > 0 && <SignedAmount tx={tx} />}
                </td>
                <td className={`${TD} whitespace-nowrap text-right`}>
                  {(tx.income ?? 0) > 0 ? null : <SignedAmount tx={tx} />}
                </td>
                <td className={`${TD} ${STICKY} whitespace-nowrap ${isSelected ? 'bg-primary-soft' : 'bg-surface'}`}>
                  <span className="flex items-center gap-1">
                    <Button
                      size="sm"
                      variant="ghost"
                      icon={Pencil}
                      aria-label={t('cash.ledger.editFor', { name: tx.description })}
                      onClick={() => handlers.onEdit(tx)}
                    >
                      {t('cash.ledger.edit')}
                    </Button>
                    <MoreMenu
                      iconOnly
                      size="sm"
                      label={t('cash.ledger.moreFor', { name: tx.description })}
                      items={ledgerMenuItems(tx, handlers, { withEdit: false, hasEvents: props.hasEvents })}
                    />
                  </span>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
