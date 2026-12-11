// Movimenti su telefono e tablet (redesign 2b-2c, scelta 18): casella, causale, data · categoria · canale,
// importo con il segno e menu delle azioni. Toccare la causale apre la modifica.
import type { JSX } from 'react';
import { MoreMenu } from '../ui/MoreMenu';
import { t } from '../i18n';
import { formatTxDate } from './ledger';
import { RowCheckbox, RowLabels, SignedAmount, ledgerMenuItems, type LedgerRowsProps } from './ledgerRow';
import { categoryName, methodName } from './transactionForm';

export function LedgerList(props: LedgerRowsProps & { hasEvents: boolean }): JSX.Element {
  const { rows, selected, handlers } = props;
  return (
    <ul className="divide-y divide-border">
      {rows.map((tx) => {
        const isSelected = selected.has(tx.id);
        return (
          <li key={tx.id} className={`flex items-start gap-1 py-2 pl-1 pr-2 ${isSelected ? 'bg-primary-soft' : ''}`}>
            <RowCheckbox tx={tx} checked={isSelected} onToggle={() => props.onToggleRow(tx.id)} />
            <div className="min-w-0 flex-1 py-1">
              <button
                type="button"
                onClick={() => handlers.onEdit(tx)}
                className="block w-full rounded-control text-left font-semibold text-foreground underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
              >
                {tx.description}
              </button>
              <span className="mt-1 block text-sm text-muted-foreground">
                {[formatTxDate(tx.date), categoryName(tx.category), methodName(tx.method)].join(' · ')}
              </span>
              <RowLabels
                tx={tx}
                eventNames={props.eventNames}
                duplicate={props.duplicateIds.has(tx.id)}
                onOpenDuplicates={props.onOpenDuplicates}
              />
            </div>
            <span className="shrink-0 py-1 text-right">
              <SignedAmount tx={tx} />
            </span>
            <MoreMenu
              iconOnly
              label={t('cash.ledger.moreFor', { name: tx.description })}
              items={ledgerMenuItems(tx, handlers, { withEdit: true, hasEvents: props.hasEvents })}
            />
          </li>
        );
      })}
    </ul>
  );
}
