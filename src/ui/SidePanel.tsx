import { useId, type JSX, type MouseEvent, type ReactNode } from 'react';
import { X } from 'lucide-react';
import { IconButton } from './Button';
import { useModalDialog } from './useModalDialog';
import { t } from '../i18n';

export interface SidePanelProps {
  open: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
  /** Id fisso del titolo (per conservare un id già usato); altrimenti se ne genera uno. */
  titleId?: string;
  /** "wide": finestre con un documento da vedere accanto ai campi (ricevuta, tessera digitale). */
  size?: 'md' | 'wide';
  /** Azioni sempre visibili in fondo, fuori dalla parte che scorre. */
  footer?: ReactNode;
}

/** Pannello laterale a destra (a tutto schermo sul telefono). Esc, Chiudi o clic sullo sfondo lo chiudono. */
export function SidePanel({
  open,
  title,
  onClose,
  children,
  titleId: fixedTitleId,
  size = 'md',
  footer,
}: SidePanelProps): JSX.Element {
  const generatedTitleId = useId();
  const titleId = fixedTitleId ?? generatedTitleId;
  const dialogRef = useModalDialog(open, onClose);

  // Un clic sullo sfondo arriva al <dialog> stesso, non al suo contenuto.
  const handleClick = (e: MouseEvent<HTMLDialogElement>) => {
    if (e.target === e.currentTarget) onClose();
  };

  return (
    <dialog
      ref={dialogRef}
      data-toast-host
      aria-labelledby={titleId}
      onClick={handleClick}
      className={`m-0 ml-auto h-dvh max-h-none w-full max-w-none bg-surface p-0 text-foreground backdrop:bg-foreground/40 ${
        size === 'wide' ? 'sm:max-w-3xl lg:max-w-6xl' : 'sm:max-w-md'
      }`}
    >
      <div className="flex h-full flex-col">
        <div className="flex items-center justify-between gap-3 border-b border-border px-4 py-3">
          <h2 id={titleId} className="text-lg font-semibold">
            {title}
          </h2>
          <IconButton icon={X} label={t('common.actions.close')} onClick={onClose} />
        </div>
        <div className="flex-1 overflow-y-auto p-4">{children}</div>
        {footer && (
          <div className="no-print flex flex-wrap items-center gap-2 border-t border-border px-4 py-3">{footer}</div>
        )}
      </div>
    </dialog>
  );
}
