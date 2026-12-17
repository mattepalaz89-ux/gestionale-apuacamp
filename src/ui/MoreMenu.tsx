import { useEffect, useId, useRef, useState, type CSSProperties, type JSX, type KeyboardEvent } from 'react';
import { createPortal } from 'react-dom';
import { MoreHorizontal, type LucideIcon } from 'lucide-react';
import { Button, IconButton } from './Button';
import { Icon } from './Icon';
import { t } from '../i18n';

export interface MoreMenuItem {
  id: string;
  /** Id da mettere sulla voce nel DOM, per conservare un id già usato (es. dalle prove). */
  domId?: string;
  label: string;
  icon?: LucideIcon;
  onSelect: () => void;
  tone?: 'danger';
  disabled?: boolean;
}

export interface MoreMenuProps {
  /** Testo del pulsante; predefinito "Altro". Con `iconOnly` è il nome per i lettori di schermo. */
  label?: string;
  items: MoreMenuItem[];
  /** Pulsante a sola icona "···" (righe delle tabelle): serve un `label` per esteso. */
  iconOnly?: boolean;
  /** md = 44 px (predefinito); sm = 36 px, solo nelle tabelle su computer. */
  size?: 'md' | 'sm';
}

const ITEM_BASE =
  'flex min-h-11 w-full items-center gap-2 px-3 py-2 text-left text-sm ' +
  'focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus';

/** Menu "Altro" con le azioni secondarie. Tastiera: frecce, Home/End, Invio/Spazio, Esc. */
export function MoreMenu({ label, items, iconOnly = false, size = 'md' }: MoreMenuProps): JSX.Element {
  const [open, setOpen] = useState(false);
  // Il menu è "fixed": nessun contenitore che scorre (es. una tabella) può tagliarlo.
  const [position, setPosition] = useState<CSSProperties>({});
  // Pacchetto D-7: il menu si apre in un portale (nella finestra aperta, se c'è, altrimenti nella pagina).
  // Dentro una cella "sticky" restava sotto la riga successiva e le ultime voci non si potevano premere.
  const [host, setHost] = useState<HTMLElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const menuId = useId();
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const itemRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const enabled = items.map((item, i) => (item.disabled ? -1 : i)).filter((i) => i >= 0);

  // Posizione del menu rispetto alla finestra, sotto il pulsante: allineato a destra, oppure a sinistra
  // se il pulsante sta nella metà sinistra (sul telefono il menu uscirebbe dallo schermo). Mai più largo
  // della finestra. Altezza stimata: una voce è alta 44 px, più il margine interno. Se sotto non c'è posto,
  // si apre in su.
  const menuPosition = (): CSSProperties => {
    const rect = triggerRef.current?.getBoundingClientRect();
    if (!rect) return {};
    const estimated = items.length * 44 + 8;
    const alignLeft = rect.left + rect.width / 2 < window.innerWidth / 2;
    const offset = Math.max(alignLeft ? rect.left : window.innerWidth - rect.right, 0);
    const horizontal: CSSProperties = alignLeft
      ? { left: offset, maxWidth: window.innerWidth - offset }
      : { right: offset, maxWidth: window.innerWidth - offset };
    return rect.bottom + 4 + estimated > window.innerHeight && rect.top > estimated
      ? { bottom: window.innerHeight - rect.top + 4, ...horizontal }
      : { top: rect.bottom + 4, ...horizontal };
  };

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
      const target = e.target as Node;
      if (!wrapperRef.current?.contains(target) && !menuRef.current?.contains(target)) setOpen(false);
    };
    // Scorrendo la pagina o la tabella il menu segue il pulsante.
    const handleScroll = () => setPosition(menuPosition());
    document.addEventListener('pointerdown', handlePointerDown);
    window.addEventListener('scroll', handleScroll, true);
    window.addEventListener('resize', handleScroll);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('scroll', handleScroll, true);
      window.removeEventListener('resize', handleScroll);
    };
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

  const toggle = () => {
    if (!open) {
      setPosition(menuPosition());
      setHost(triggerRef.current?.closest('dialog') ?? document.body);
    }
    setOpen((o) => !o);
  };

  const select = (item: MoreMenuItem) => {
    if (item.disabled) return;
    close(true);
    item.onSelect();
  };

  return (
    <div ref={wrapperRef} className="relative inline-block">
      {iconOnly ? (
        <IconButton
          ref={triggerRef}
          icon={MoreHorizontal}
          label={label ?? t('common.actions.more')}
          size={size}
          aria-haspopup="menu"
          aria-expanded={open}
          aria-controls={open ? menuId : undefined}
          onClick={toggle}
        />
      ) : (
        <Button
          ref={triggerRef}
          variant="secondary"
          size={size}
          icon={MoreHorizontal}
          aria-haspopup="menu"
          aria-expanded={open}
          aria-controls={open ? menuId : undefined}
          onClick={toggle}
        >
          {label ?? t('common.actions.more')}
        </Button>
      )}
      {open &&
        host &&
        createPortal(
          <div
            ref={menuRef}
            id={menuId}
            role="menu"
            onKeyDown={handleKeyDown}
            style={position}
            className="fixed z-50 min-w-48 rounded-control border border-border bg-surface py-1 shadow-sm"
          >
            {items.map((item, i) => (
              <button
                key={item.id}
                id={item.domId}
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
          </div>,
          host,
        )}
    </div>
  );
}
