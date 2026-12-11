// Finestra dei possibili movimenti doppi (redesign 2b-2d, DUP-01…05): stesse funzioni e stesso comportamento di oggi,
// nel pannello laterale. Eliminare non chiede conferma: l'esito con "Annulla" compare dentro la finestra,
// perché il messaggio in fondo alla pagina resterebbe dietro la finestra aperta.
import { useEffect, useId, useMemo, useState, type JSX } from 'react';
import { EyeOff, RotateCcw, ShieldCheck, Trash2, X } from 'lucide-react';
import type { CashTransaction, DuplicateDetectionMode, DuplicateTransactionGroup } from '../types';
import type { TransactionRemoval } from '../utils/storage';
import { Button, IconButton } from '../ui/Button';
import { EmptyState } from '../ui/EmptyState';
import { SidePanel } from '../ui/SidePanel';
import { StatusBadge } from '../ui/StatusBadge';
import { formatCurrency, t, tPlural, type MessageKey } from '../i18n';
import { categoryName, methodName } from './transactionForm';
import { formatTxDate } from './ledger';

export interface DuplicatesPanelProps {
  open: boolean;
  onClose(): void;
  groups: DuplicateTransactionGroup[];
  /** Ciò che serve ad Annulla, o null se l'app ha rifiutato l'eliminazione. */
  onDeleteTransactions(ids: string[]): TransactionRemoval[] | null;
  onRestoreTransactions?(removals: TransactionRemoval[]): boolean;
  onIgnoreGroupSignature(signature: string): void;
  onIgnoreAllGroups?(signatures: string[]): void;
  ignoredCount: number;
  onResetIgnoredGroups(): void;
  mode?: DuplicateDetectionMode;
  onChangeMode?(mode: DuplicateDetectionMode): void;
}

const MODES: { value: DuplicateDetectionMode; label: MessageKey }[] = [
  { value: 'strict', label: 'cash.duplicates.mode.strict' },
  { value: 'same_day', label: 'cash.duplicates.mode.sameDay' },
  { value: 'off', label: 'cash.duplicates.mode.off' },
];

interface Status {
  message: string;
  removals?: TransactionRemoval[];
}

const signedAmount = (tx: CashTransaction) =>
  tx.income ? `+${formatCurrency(tx.income)}` : `−${formatCurrency(tx.expense || 0)}`;

export function DuplicatesPanel(props: DuplicatesPanelProps): JSX.Element {
  const { open, groups, ignoredCount, mode = 'strict' } = props;
  const suggested = useMemo(() => groups.flatMap((g) => g.duplicateTransactions.map((tx) => tx.id)), [groups]);
  const allIds = useMemo(() => groups.flatMap((g) => g.allTransactions.map((tx) => tx.id)), [groups]);
  const [selected, setSelected] = useState<Set<string>>(() => new Set(open ? suggested : []));
  const [status, setStatus] = useState<Status | null>(null);

  // Come oggi: all'apertura, e quando cambiano i gruppi, sono scelti i doppi suggeriti.
  useEffect(() => {
    if (open) setSelected(new Set(suggested));
  }, [open, suggested]);
  useEffect(() => {
    if (!open) setStatus(null);
  }, [open]);

  const toggle = (id: string) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const remove = (ids: string[]) => {
    if (ids.length === 0) return;
    const removals = props.onDeleteTransactions(ids);
    if (!removals || removals.length === 0) return;
    setSelected((prev) => new Set([...prev].filter((id) => !ids.includes(id))));
    setStatus({ message: tPlural('cash.ledger.deleted', removals.length), removals });
  };

  const undo = () => {
    const removals = status?.removals;
    setStatus(null);
    if (removals) props.onRestoreTransactions?.(removals);
  };

  const ignoreAll = () => {
    props.onIgnoreAllGroups?.(groups.map((g) => g.signature));
    setStatus({ message: t('cash.duplicates.ignoredAll') });
  };

  const allSelected = allIds.length > 0 && selected.size === allIds.length;
  const selectedTotal = groups
    .flatMap((g) => g.allTransactions)
    .filter((tx) => selected.has(tx.id))
    .reduce((acc, tx) => acc + (tx.income || 0) + (tx.expense || 0), 0);

  return (
    <SidePanel open={open} title={t('cash.duplicates.title')} titleId="duplicate-modal-title" onClose={props.onClose}>
      <div className="flex min-h-full flex-col gap-4">
        {status && (
          <DuplicatesStatus
            message={status.message}
            onUndo={status.removals && props.onRestoreTransactions ? undo : undefined}
            onDismiss={() => setStatus(null)}
          />
        )}

        <p className="text-base text-muted-foreground">{t('cash.duplicates.intro')}</p>

        {props.onChangeMode && (
          <div className="flex flex-col gap-2">
            <p className="text-sm font-medium text-foreground">{t('cash.duplicates.mode.label')}</p>
            <div
              role="group"
              aria-label={t('cash.duplicates.mode.label')}
              className="grid grid-cols-3 gap-1 rounded-control bg-surface-muted p-1"
            >
              {MODES.map((m) => (
                <button
                  key={m.value}
                  type="button"
                  aria-pressed={mode === m.value}
                  onClick={() => props.onChangeMode?.(m.value)}
                  className={
                    'min-h-11 rounded-control px-2 text-sm font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus ' +
                    (mode === m.value
                      ? 'bg-surface text-foreground shadow-sm'
                      : 'text-muted-foreground hover:text-foreground')
                  }
                >
                  {t(m.label)}
                </button>
              ))}
            </div>
            <p className="text-sm text-muted-foreground">{t('cash.duplicates.mode.hint')}</p>
          </div>
        )}

        {groups.length === 0 ? (
          <EmptyState
            icon={ShieldCheck}
            title={t('cash.duplicates.empty.title')}
            description={t('cash.duplicates.empty.description')}
            action={
              ignoredCount > 0 ? (
                <Button variant="secondary" icon={RotateCcw} onClick={props.onResetIgnoredGroups}>
                  {tPlural('cash.duplicates.restoreIgnored', ignoredCount)}
                </Button>
              ) : undefined
            }
          />
        ) : (
          <>
            <div className="flex flex-wrap gap-2">
              <Button
                id="btn-select-suggested-duplicates"
                variant="secondary"
                onClick={() => setSelected(new Set(suggested))}
              >
                {t('cash.duplicates.selectSuggested', { count: suggested.length })}
              </Button>
              <Button
                id="btn-select-all-group-rows"
                variant="secondary"
                onClick={() => setSelected(allSelected ? new Set() : new Set(allIds))}
              >
                {allSelected
                  ? t('cash.duplicates.deselectAll')
                  : t('cash.duplicates.selectAll', { count: allIds.length })}
              </Button>
              {props.onIgnoreAllGroups && (
                <Button id="btn-ignore-all-duplicate-groups" variant="ghost" icon={EyeOff} onClick={ignoreAll}>
                  {t('cash.duplicates.ignoreAll', { count: groups.length })}
                </Button>
              )}
              {ignoredCount > 0 && (
                <Button variant="ghost" icon={RotateCcw} onClick={props.onResetIgnoredGroups}>
                  {tPlural('cash.duplicates.showIgnored', ignoredCount)}
                </Button>
              )}
            </div>

            <ul className="flex flex-col gap-4">
              {groups.map((group) => (
                <DuplicateGroupItem
                  key={group.groupId}
                  group={group}
                  selected={selected}
                  onToggle={toggle}
                  onDelete={(tx) => remove([tx.id])}
                  onIgnore={() => props.onIgnoreGroupSignature(group.signature)}
                />
              ))}
            </ul>

            <div className="sticky bottom-0 -mx-4 -mb-4 mt-auto flex flex-wrap items-center justify-between gap-3 border-t border-border bg-surface px-4 py-3">
              <p className="text-sm text-muted-foreground tabular-nums">
                {tPlural('cash.duplicates.selected', selected.size, { amount: formatCurrency(selectedTotal) })}
              </p>
              <Button
                id="btn-delete-selected-duplicates"
                variant="danger"
                icon={Trash2}
                disabled={selected.size === 0}
                onClick={() => remove([...selected])}
              >
                {t('cash.duplicates.deleteSelected', { count: selected.size })}
              </Button>
            </div>
          </>
        )}
      </div>
    </SidePanel>
  );
}

function DuplicateGroupItem(p: {
  group: DuplicateTransactionGroup;
  selected: Set<string>;
  onToggle(id: string): void;
  onDelete(tx: CashTransaction): void;
  onIgnore(): void;
}): JSX.Element {
  const { group } = p;
  const span =
    group.daysSpan === 0 ? t('cash.duplicates.group.sameDay') : tPlural('cash.duplicates.group.within', group.daysSpan);
  const sign = group.direction === 'income' ? '+' : '−';
  return (
    <li className="flex flex-col rounded-card border border-border">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-3 py-2">
        <p className="flex flex-wrap items-center gap-2 text-base">
          <span className="font-semibold text-foreground">{group.personName}</span>
          <span
            className={`font-semibold tabular-nums ${group.direction === 'income' ? 'text-success' : 'text-foreground'}`}
          >
            {`${sign}${formatCurrency(group.amount)}`}
          </span>
          <span className="text-sm text-muted-foreground">{span}</span>
        </p>
        <Button variant="ghost" size="sm" icon={EyeOff} onClick={p.onIgnore}>
          {t('cash.duplicates.group.ignore')}
        </Button>
      </div>
      <ul className="flex flex-col divide-y divide-border">
        {group.allTransactions.map((tx, index) => (
          <DuplicateRow
            key={tx.id}
            tx={tx}
            isFirst={index === 0}
            checked={p.selected.has(tx.id)}
            onToggle={() => p.onToggle(tx.id)}
            onDelete={() => p.onDelete(tx)}
          />
        ))}
      </ul>
    </li>
  );
}

function DuplicateRow(p: {
  tx: CashTransaction;
  isFirst: boolean;
  checked: boolean;
  onToggle(): void;
  onDelete(): void;
}): JSX.Element {
  const id = useId();
  const { tx } = p;
  return (
    <li className="flex items-start gap-3 px-3 py-3">
      <input
        id={id}
        type="checkbox"
        className="mt-1 size-5 shrink-0 accent-primary"
        checked={p.checked}
        onChange={p.onToggle}
      />
      <label htmlFor={id} className="flex min-w-0 flex-1 cursor-pointer flex-col gap-1">
        <span>
          <StatusBadge tone={p.isFirst ? 'success' : 'warning'}>
            {t(p.isFirst ? 'cash.duplicates.row.keep' : 'cash.duplicates.row.duplicate')}
          </StatusBadge>
        </span>
        <span className="break-words text-base text-foreground">{tx.description}</span>
        <span className="text-sm text-muted-foreground tabular-nums">
          {`${formatTxDate(tx.date)} · ${categoryName(tx.category)} · ${methodName(tx.method)}`}
        </span>
      </label>
      <span
        className={`shrink-0 pt-1 text-base font-semibold tabular-nums ${tx.income ? 'text-success' : 'text-foreground'}`}
      >
        {signedAmount(tx)}
      </span>
      <IconButton
        icon={Trash2}
        variant="ghost"
        label={t('cash.duplicates.row.delete', { description: tx.description })}
        onClick={p.onDelete}
      />
    </li>
  );
}

/** Esito dentro la finestra, con "Annulla" quando l'azione si può annullare. */
export function DuplicatesStatus(p: { message: string; onUndo?: () => void; onDismiss: () => void }): JSX.Element {
  return (
    <div
      role="status"
      className="flex flex-wrap items-center gap-3 rounded-control border border-border-strong bg-surface-muted py-2 pl-4 pr-2"
    >
      <p className="flex-1 text-base text-foreground">{p.message}</p>
      <div className="flex items-center gap-1">
        {p.onUndo && (
          <Button variant="ghost" onClick={p.onUndo}>
            {t('common.actions.undo')}
          </Button>
        )}
        <IconButton icon={X} variant="ghost" label={t('cash.notices.dismiss')} onClick={p.onDismiss} />
      </div>
    </div>
  );
}
