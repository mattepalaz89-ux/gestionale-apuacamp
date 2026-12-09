import { useEffect, useId, useRef, useState, type JSX, type KeyboardEvent } from 'react';
import { MoreHorizontal, type LucideIcon } from 'lucide-react';
import { Button } from './Button';
import { Icon } from './Icon';
import { t } from '../i18n';

export interface MoreMenuItem {
  id: string;
  label: string;
  icon?: LucideIcon;
  onSelect: () => void;
  tone?: 'danger';
  disabled?: boolean;
}

export interface MoreMenuProps {
  /** Testo del pulsante; predefinito "Altro". */
  label?: string;
  items: MoreMenuItem[];
}

const ITEM_BASE =
  'flex min-h-11 w-full items-center gap-2 px-3 py-2 text-left text-sm ' +
  'focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus';

/** Menu "Altro" con le azioni secondarie. Tastiera: frecce, Home/End, Invio/Spazio, Esc. */
export function MoreMenu({ label, items }: MoreMenuProps): JSX.Element {
  const [open, setOpen] = useState(false);
  const menuId = useId();
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const itemRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const enabled = items.map((item, i) => (item.disabled ? -1 : i)).filter((i) => i >= 0);

  const focusItem = (index: number | undefined) => {
    if (index !== undefined) itemRefs.current[index]?.focus();
  };

  const close = (returnFocus: boolean) => {
    setOpen(false);
    if (returnFocus) triggerRef.current?.focus();
  };

  useEffect(() => {
    if (!open) return;
    focusItem(enabled[0]);
    // Un clic fuori dal menu lo chiude senza spostare il focus.
    const handlePointerDown = (e: PointerEvent) => {
      if (!wrapperRef.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', handlePointerDown);
    return () => document.removeEventListener('pointerdown', handlePointerDown);
    // Il focus iniziale si decide solo all'apertura, non a ogni cambio di `items`.
  }, [open]);

  const handleKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const current = itemRefs.current.findIndex((el) => el === document.activeElement);
    const pos = enabled.indexOf(current);
    const last = enabled.length - 1;
    switch (e.key) {
      case 'ArrowDown':
        e.preventDefault();
        focusItem(enabled[pos < 0 || pos === last ? 0 : pos + 1]);
        break;
      case 'ArrowUp':
        e.preventDefault();
        focusItem(enabled[pos <= 0 ? last : pos - 1]);
        break;
      case 'Home':
        e.preventDefault();
        focusItem(enabled[0]);
        break;
      case 'End':
        e.preventDefault();
        focusItem(enabled[last]);
        break;
      case 'Escape':
        e.preventDefault();
        close(true);
        break;
      case 'Tab':
        close(false);
        break;
    }
  };

  const select = (item: MoreMenuItem) => {
    if (item.disabled) return;
    close(true);
    item.onSelect();
  };

  return (
    <div ref={wrapperRef} className="relative inline-block">
      <Button
        ref={triggerRef}
        variant="secondary"
        icon={MoreHorizontal}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        onClick={() => setOpen((o) => !o)}
      >
        {label ?? t('common.actions.more')}
      </Button>
      {open && (
        <div
          id={menuId}
          role="menu"
          onKeyDown={handleKeyDown}
          className="absolute right-0 z-50 mt-1 min-w-48 rounded-control border border-border bg-surface py-1 shadow-sm"
        >
          {items.map((item, i) => (
            <button
              key={item.id}
              ref={(el) => {
                itemRefs.current[i] = el;
              }}
              type="button"
              role="menuitem"
              tabIndex={-1}
              aria-disabled={item.disabled || undefined}
              onClick={() => select(item)}
              className={`${ITEM_BASE} ${
                item.disabled
                  ? 'cursor-not-allowed text-muted-foreground'
                  : item.tone === 'danger'
                    ? 'text-danger hover:bg-danger-soft'
                    : 'text-foreground hover:bg-surface-muted'
              }`}
            >
              {item.icon && <Icon icon={item.icon} />}
              {item.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
