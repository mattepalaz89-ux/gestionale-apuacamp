// "Ultimi movimenti" della pagina Andamento (redesign 2b-3, CRU-06).
import type { JSX } from 'react';
import { ArrowRight } from 'lucide-react';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { t } from '../i18n';
import type { CashTransaction } from '../types';
import { formatTxDate } from '../cash/ledger';
import { SignedAmount } from '../cash/ledgerRow';
import { categoryName, methodName } from '../cash/transactionForm';

export interface RecentTransactionsProps {
  /** Già i più recenti (`latestTransactions`). */
  transactions: CashTransaction[];
  onOpenCash(): void;
}

export function RecentTransactions({ transactions, onOpenCash }: RecentTransactionsProps): JSX.Element {
  return (
    <Card title={t('trend.recent.title')}>
      <div className="flex flex-col gap-3">
        {transactions.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t('trend.recent.empty')}</p>
        ) : (
          <ul className="flex flex-col divide-y divide-border">
            {transactions.map((tx) => (
              <li key={tx.id} className="flex items-start justify-between gap-3 py-2 text-sm">
                <div className="flex min-w-0 flex-col gap-1">
                  <span className="break-words text-foreground">{tx.description}</span>
                  <span className="text-muted-foreground">
                    {[formatTxDate(tx.date), categoryName(tx.category), methodName(tx.method)].join(' · ')}
                  </span>
                </div>
                <span className="shrink-0">
                  <SignedAmount tx={tx} />
                </span>
              </li>
            ))}
          </ul>
        )}
        <div>
          <Button variant="ghost" size="sm" icon={ArrowRight} onClick={onOpenCash}>
            {t('trend.recent.open')}
          </Button>
        </div>
      </div>
    </Card>
  );
}
