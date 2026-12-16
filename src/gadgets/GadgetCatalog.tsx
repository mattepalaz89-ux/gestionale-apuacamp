// Catalogo dei gadget (redesign 2b-12, GAD-01): articoli con prezzo, varianti, pezzi in magazzino e matita per modificarli.
import type { JSX } from 'react';
import { Pencil, ShoppingBag } from 'lucide-react';
import type { GadgetItem } from '../types';
import { IconButton } from '../ui/Button';
import { EmptyState } from '../ui/EmptyState';
import { formatCurrency, t, tPlural } from '../i18n';

export function GadgetCatalog({ items, onEdit }: { items: GadgetItem[]; onEdit(item: GadgetItem): void }): JSX.Element {
  return (
    <section
      data-testid="gadgets-catalog"
      aria-labelledby="gadgets-catalog-title"
      className="rounded-card border border-border bg-surface"
    >
      <div className="flex flex-col gap-1 border-b border-border p-4">
        <h2 id="gadgets-catalog-title" className="text-lg font-semibold">
          {t('gadgets.catalog.title', { count: items.length })}
        </h2>
        <p className="text-sm text-muted-foreground">{t('gadgets.catalog.hint')}</p>
      </div>
      {items.length === 0 ? (
        <div className="p-4">
          <EmptyState
            icon={ShoppingBag}
            title={t('gadgets.catalog.empty')}
            description={t('gadgets.catalog.emptyHint')}
          />
        </div>
      ) : (
        <ul className="grid grid-cols-1 gap-3 p-4 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((g) => (
            <li
              key={g.id}
              data-testid={`gadget-item-${g.id}`}
              className="flex items-start gap-3 rounded-card bg-surface-muted p-3"
            >
              <div className="flex min-w-0 flex-1 flex-col gap-1">
                <span className="font-medium break-words">{g.name}</span>
                {g.variants && <span className="text-sm text-muted-foreground break-words">{g.variants}</span>}
                <span className="text-sm tabular-nums">
                  {formatCurrency(g.unitPrice)} · {tPlural('gadgets.catalog.stock', g.stockCount)}
                </span>
              </div>
              <IconButton
                id={`btn-gadget-edit-${g.id}`}
                icon={Pencil}
                label={t('gadgets.item.editFor', { name: g.name })}
                onClick={() => onEdit(g)}
              />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
