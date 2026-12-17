// Finestra di emissione (pacchetto D-7, RCV-06, RCV-07): le voci del documento, lo sconto con la sua dicitura
// e il buono spesa. Le voci si aggiungono dal menu «Aggiungi una voce» e si tolgono subito.
import { useId, type JSX } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import type { ReceiptLineItem } from '../types';
import { formatEuro } from '../utils/finance';
import { Button, IconButton } from '../ui/Button';
import { CONTROL_CLASS, Field } from '../ui/Field';
import { MoreMenu } from '../ui/MoreMenu';
import { t, type MessageKey } from '../i18n';
import type { DiscountKind, QuickLineKind } from './receiptIssue';

const QUICK_KINDS: readonly QuickLineKind[] = ['evento', 'doposcuola', 'tessera', 'gadget', 'libera'];
const GROUP_CLASS = 'flex flex-col gap-4 rounded-card border border-border p-4';

export interface ReceiptLinesEditorProps {
  lineItems: ReceiptLineItem[];
  onChangeLine(id: string, patch: Partial<ReceiptLineItem>): void;
  onRemoveLine(id: string): void;
  onAddLine(kind: QuickLineKind): void;
  totals: { grossTotal: number; discountAmount: number; voucherApplied: number; netTotal: number };
  discountType: DiscountKind;
  discountValue: number;
  discountLabel: string;
  savedDiscountLabels: string[];
  onDiscountType(kind: DiscountKind): void;
  onDiscountValue(value: number): void;
  onDiscountLabel(label: string): void;
  onDiscountLabelDone(): void;
  voucherApplied: number;
  onVoucherApplied(value: number): void;
  /** Credito del socio, se c'è: compare «Usa il credito». */
  voucherBalance?: number;
  /** Presente quando il buono si può scalare dal credito del socio. */
  onScaleVoucher?: () => void;
}

const amount = (raw: string): number => {
  const n = Number(raw);
  return Number.isFinite(n) ? n : 0;
};

export function ReceiptLinesEditor(props: ReceiptLinesEditorProps): JSX.Element {
  const listId = useId();
  const { lineItems, totals } = props;
  return (
    <div className="flex flex-col gap-6">
      <section aria-labelledby={`${listId}-lines`} className={GROUP_CLASS}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 id={`${listId}-lines`} className="text-base font-semibold">
            {t('receipts.issue.lines.title')}
          </h3>
          <MoreMenu
            label={t('receipts.issue.lines.add')}
            items={QUICK_KINDS.map((kind) => ({
              id: kind,
              domId: `btn-receipt-add-line-${kind}`,
              label: t(`receipts.issue.lines.kinds.${kind}` as MessageKey),
              icon: Plus,
              onSelect: () => props.onAddLine(kind),
            }))}
          />
        </div>
        <ul className="flex flex-col gap-3">
          {lineItems.map((item, index) => (
            <li
              key={item.id}
              data-testid={`receipt-line-${index}`}
              className={`flex flex-col gap-3 rounded-control border border-border p-3 sm:flex-row sm:items-end ${
                item.enabled ? '' : 'bg-surface-muted'
              }`}
            >
              <label className="flex min-h-11 shrink-0 items-center gap-2 text-sm font-medium">
                <input
                  type="checkbox"
                  className="size-5 accent-primary"
                  checked={item.enabled}
                  onChange={(e) => props.onChangeLine(item.id, { enabled: e.target.checked })}
                />
                {t('receipts.issue.lines.include')}
              </label>
              <div className="min-w-0 flex-1">
                <Field label={t('receipts.issue.lines.description', { n: index + 1 })}>
                  {(c) => (
                    <input
                      {...c}
                      className={CONTROL_CLASS}
                      value={item.title}
                      onChange={(e) => props.onChangeLine(item.id, { title: e.target.value })}
                    />
                  )}
                </Field>
              </div>
              <div className="flex items-end gap-2">
                <div className="w-32">
                  <Field label={t('receipts.issue.lines.amount')}>
                    {(c) => (
                      <input
                        {...c}
                        type="number"
                        step="0.5"
                        inputMode="decimal"
                        className={`${CONTROL_CLASS} text-right tabular-nums`}
                        value={item.amount}
                        onChange={(e) => props.onChangeLine(item.id, { amount: amount(e.target.value) })}
                      />
                    )}
                  </Field>
                </div>
                {lineItems.length > 1 && (
                  <IconButton
                    icon={Trash2}
                    label={t('receipts.issue.lines.remove', { title: item.title || String(index + 1) })}
                    onClick={() => props.onRemoveLine(item.id)}
                  />
                )}
              </div>
            </li>
          ))}
        </ul>
        <p className="text-sm text-muted-foreground tabular-nums" data-testid="receipt-lines-total">
          {t('receipts.issue.lines.total', {
            gross: formatEuro(totals.grossTotal),
            net: formatEuro(totals.netTotal),
          })}
        </p>
      </section>

      <section aria-labelledby={`${listId}-discount`} className={GROUP_CLASS}>
        <h3 id={`${listId}-discount`} className="text-base font-semibold">
          {t('receipts.issue.discount.title')}
        </h3>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field id="select-receipt-discount-type" label={t('receipts.issue.discount.type')}>
            {(c) => (
              <select
                {...c}
                className={CONTROL_CLASS}
                value={props.discountType}
                onChange={(e) => props.onDiscountType(e.target.value as DiscountKind)}
              >
                <option value="none">{t('receipts.issue.discount.none')}</option>
                <option value="fixed">{t('receipts.issue.discount.fixed')}</option>
                <option value="percent">{t('receipts.issue.discount.percent')}</option>
              </select>
            )}
          </Field>
          {props.discountType !== 'none' && (
            <Field
              id="input-receipt-discount-value"
              label={t(
                props.discountType === 'percent'
                  ? 'receipts.issue.discount.valuePercent'
                  : 'receipts.issue.discount.valueFixed',
              )}
            >
              {(c) => (
                <input
                  {...c}
                  type="number"
                  min={0}
                  step="0.5"
                  inputMode="decimal"
                  className={`${CONTROL_CLASS} text-right tabular-nums`}
                  value={props.discountValue}
                  onChange={(e) => props.onDiscountValue(Math.max(0, amount(e.target.value)))}
                />
              )}
            </Field>
          )}
        </div>
        {props.discountType !== 'none' && (
          <Field
            id="input-receipt-discount-label"
            label={t('receipts.issue.discount.label')}
            hint={t('receipts.issue.discount.labelHint')}
          >
            {(c) => (
              <>
                <input
                  {...c}
                  list={`${listId}-labels`}
                  className={CONTROL_CLASS}
                  value={props.discountLabel}
                  onChange={(e) => props.onDiscountLabel(e.target.value)}
                  onBlur={props.onDiscountLabelDone}
                />
                <datalist id={`${listId}-labels`}>
                  {props.savedDiscountLabels.map((l) => (
                    <option key={l} value={l} />
                  ))}
                </datalist>
              </>
            )}
          </Field>
        )}
        <div className="flex flex-col gap-3">
          <div className="max-w-xs">
            <Field
              id="input-receipt-voucher"
              label={t('receipts.issue.voucher.label')}
              hint={
                props.voucherBalance && props.voucherBalance > 0
                  ? t('receipts.issue.voucher.balance', { amount: formatEuro(props.voucherBalance) })
                  : undefined
              }
            >
              {(c) => (
                <input
                  {...c}
                  type="number"
                  min={0}
                  step="0.5"
                  inputMode="decimal"
                  className={`${CONTROL_CLASS} text-right tabular-nums`}
                  value={props.voucherApplied}
                  onChange={(e) => props.onVoucherApplied(Math.max(0, amount(e.target.value)))}
                />
              )}
            </Field>
          </div>
          <div className="flex flex-wrap gap-2">
            {props.voucherBalance !== undefined && props.voucherBalance > 0 && (
              <Button
                variant="secondary"
                onClick={() =>
                  props.onVoucherApplied(
                    Math.min(props.voucherBalance ?? 0, Math.max(0, totals.grossTotal - totals.discountAmount)),
                  )
                }
              >
                {t('receipts.issue.voucher.use', { amount: formatEuro(props.voucherBalance) })}
              </Button>
            )}
            {props.onScaleVoucher && (
              <Button id="btn-receipt-scale-voucher" variant="secondary" onClick={props.onScaleVoucher}>
                {t('receipts.issue.voucher.scale')}
              </Button>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
