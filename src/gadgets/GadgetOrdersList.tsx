// Elenco degli ordini di gadget (redesign 2b-12, GAD-03, GAD-06…GAD-09): ricerca, filtro, caselle sulla riga,
// «Ricevuta», «Email» precompilata e menu «…» con Elimina.
import type { JSX } from 'react';
import { Mail, Printer, Search, ShoppingBag, Trash2 } from 'lucide-react';
import type { GadgetOrder } from '../types';
import { Button } from '../ui/Button';
import { CONTROL_CLASS } from '../ui/Field';
import { EmptyState } from '../ui/EmptyState';
import { Icon } from '../ui/Icon';
import { MoreMenu } from '../ui/MoreMenu';
import { formatCurrency, t, type MessageKey } from '../i18n';
import { formatIsoToDisplay } from '../utils/dates';
import { ORDER_FILTERS, type OrderFilter } from './gadgetsPage';

const LINK_CLASS =
  'inline-flex min-h-11 items-center gap-2 rounded-control border border-border px-3 text-sm font-medium hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus';

type CheckKey = 'isPaid' | 'isDelivered' | 'confirmationEmailSent';
const CHECKS: readonly { key: CheckKey; label: MessageKey; id: string }[] = [
  { key: 'isPaid', label: 'gadgets.list.paid', id: 'paid' },
  { key: 'isDelivered', label: 'gadgets.list.delivered', id: 'delivered' },
  { key: 'confirmationEmailSent', label: 'gadgets.list.emailSent', id: 'email' },
];

export interface GadgetOrdersListHandlers {
  onToggle(order: GadgetOrder, key: CheckKey): void;
  /** Assente se la pagina non può aprire la finestra delle ricevute. */
  onReceipt?(order: GadgetOrder): void;
  onEmail(order: GadgetOrder): void;
  onDelete(order: GadgetOrder): void;
}

export function GadgetOrdersList({
  orders,
  allCount,
  counts,
  filter,
  onFilter,
  query,
  onQuery,
  emailLink,
  h,
}: {
  orders: GadgetOrder[];
  allCount: number;
  counts: Record<OrderFilter, number>;
  filter: OrderFilter;
  onFilter(f: OrderFilter): void;
  query: string;
  onQuery(q: string): void;
  emailLink(order: GadgetOrder): string;
  h: GadgetOrdersListHandlers;
}): JSX.Element {
  return (
    <section
      data-testid="gadgets-orders"
      aria-label={t('gadgets.list.label')}
      className="rounded-card border border-border bg-surface"
    >
      <div className="flex flex-wrap items-end gap-4 border-b border-border p-4">
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <label htmlFor="input-gadgets-search" className="text-sm font-medium">
            {t('gadgets.filters.search')}
          </label>
          <div className="relative">
            <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center">
              <Icon icon={Search} />
            </span>
            <input
              id="input-gadgets-search"
              type="search"
              className={`${CONTROL_CLASS} w-full pl-12`}
              placeholder={t('gadgets.filters.searchHint')}
              value={query}
              onChange={(e) => onQuery(e.target.value)}
            />
          </div>
        </div>
        <div className="flex min-w-0 flex-col gap-1">
          <label htmlFor="select-gadgets-filter" className="text-sm font-medium">
            {t('gadgets.filters.status')}
          </label>
          <select
            id="select-gadgets-filter"
            className={CONTROL_CLASS}
            value={filter}
            onChange={(e) => onFilter(e.target.value as OrderFilter)}
          >
            {ORDER_FILTERS.map((f) => (
              <option key={f} value={f}>
                {f === 'ALL'
                  ? t('gadgets.filters.all', { count: allCount })
                  : t(`gadgets.filters.${f}`, { count: counts[f] })}
              </option>
            ))}
          </select>
        </div>
      </div>
      {orders.length === 0 ? (
        <div className="p-4">
          <EmptyState
            icon={ShoppingBag}
            title={allCount === 0 ? t('gadgets.list.empty') : t('gadgets.list.emptyFiltered')}
            description={allCount === 0 ? t('gadgets.list.emptyHint') : undefined}
          />
        </div>
      ) : (
        <ul className="divide-y divide-border">
          {orders.map((o) => (
            <li key={o.id} data-testid={`gadget-order-${o.id}`} className="flex flex-col gap-3 p-4">
              <div className="flex flex-wrap items-start gap-3">
                <div className="flex min-w-0 flex-1 flex-col gap-1">
                  <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                    <span className="font-semibold break-words">{o.childName}</span>
                    <span className="text-sm text-muted-foreground tabular-nums">{formatIsoToDisplay(o.date)}</span>
                  </div>
                  {(o.parentName || o.parentEmail) && (
                    <span className="text-sm text-muted-foreground break-words">
                      {[o.parentName, o.parentEmail].filter(Boolean).join(' · ')}
                    </span>
                  )}
                  <span className="text-sm break-words">
                    {t('gadgets.list.article', { name: o.gadgetName, variant: o.variant, quantity: o.quantity })}
                  </span>
                  {o.notes && <span className="text-sm text-muted-foreground break-words">{o.notes}</span>}
                </div>
                <span className="font-semibold tabular-nums">{formatCurrency(o.totalPrice)}</span>
              </div>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                {CHECKS.map((c) => (
                  <label key={c.key} className="inline-flex min-h-11 cursor-pointer items-center gap-2 text-sm">
                    <input
                      id={`check-gadget-${c.id}-${o.id}`}
                      type="checkbox"
                      className="size-4 shrink-0 accent-primary"
                      aria-label={t('gadgets.list.checkLabel', { what: t(c.label), child: o.childName })}
                      checked={Boolean(o[c.key])}
                      onChange={() => h.onToggle(o, c.key)}
                    />
                    <span className={o[c.key] ? 'font-medium' : 'text-muted-foreground'}>{t(c.label)}</span>
                  </label>
                ))}
                <div className="ml-auto flex flex-wrap items-center gap-2">
                  {h.onReceipt && (
                    <Button
                      id={`btn-gadget-receipt-${o.id}`}
                      variant="secondary"
                      icon={Printer}
                      aria-label={t('gadgets.list.receiptLabel', { child: o.childName })}
                      onClick={() => h.onReceipt?.(o)}
                    >
                      {t('gadgets.list.receipt')}
                    </Button>
                  )}
                  <a
                    id={`btn-gadget-email-${o.id}`}
                    href={emailLink(o)}
                    className={LINK_CLASS}
                    aria-label={t('gadgets.list.emailLabel', { child: o.childName })}
                    onClick={() => h.onEmail(o)}
                  >
                    <Icon icon={Mail} />
                    {t('gadgets.list.email')}
                  </a>
                  <MoreMenu
                    label={t('gadgets.list.more', { child: o.childName })}
                    iconOnly
                    items={[
                      {
                        id: 'delete',
                        domId: `btn-gadget-delete-${o.id}`,
                        label: t('gadgets.list.delete'),
                        icon: Trash2,
                        tone: 'danger',
                        onSelect: () => h.onDelete(o),
                      },
                    ]}
                  />
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
