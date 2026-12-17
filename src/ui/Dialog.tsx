import { useId, type JSX, type ReactNode, type RefObject } from 'react';
import { useModalDialog } from './useModalDialog';

export interface DialogProps {
  open: boolean;
  title: string;
  /** Id fisso della finestra (per conservare un id già usato, es. `drive-loading-overlay`). */
  id?: string;
  children?: ReactNode;
  /** Pulsanti in fondo, dal meno al più importante (sul telefono vanno in colonna, il principale in alto). */
  actions?: ReactNode;
  /** Senza `onClose` la finestra è bloccante: Esc non la chiude e, se il browser la chiude lo stesso, si riapre. */
  onClose?: () => void;
  tone?: 'default' | 'danger';
  size?: 'md' | 'lg';
  initialFocusRef?: RefObject<HTMLElement | null>;
}

/** Finestra al centro dello schermo, per i messaggi del sistema che chiedono una scelta. */
export function Dialog({
  open,
  title,
  id,
  children,
  actions,
  onClose,
  tone = 'default',
  size = 'md',
  initialFocusRef,
}: DialogProps): JSX.Element {
  const titleId = useId();
  const dialogRef = useModalDialog(
    open,
    () => {
      if (onClose) onClose();
      else if (dialogRef.current && !dialogRef.current.open) dialogRef.current.showModal();
    },
    initialFocusRef,
  );

  return (
    <dialog
      ref={dialogRef}
      id={id}
      aria-labelledby={titleId}
      onCancel={(e) => {
        if (!onClose) e.preventDefault();
      }}
      className={`no-print m-auto w-full rounded-card bg-surface p-6 text-foreground backdrop:bg-foreground/40 ${
        size === 'lg' ? 'max-w-3xl' : 'max-w-md'
      }`}
    >
      <h2 id={titleId} className={`text-lg font-semibold ${tone === 'danger' ? 'text-danger' : ''}`}>
        {title}
      </h2>
      {children && <div className="mt-3 flex flex-col gap-3 text-base">{children}</div>}
      {actions && (
        <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:flex-wrap sm:justify-end">{actions}</div>
      )}
    </dialog>
  );
}
