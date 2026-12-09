import { useId, useRef, type JSX } from 'react';
import { Button } from './Button';
import { useModalDialog } from './useModalDialog';
import { t } from '../i18n';

export interface ConfirmDialogProps {
  open: boolean;
  /** Una domanda, es. "Eliminare il movimento?". */
  title: string;
  description?: string;
  /** Verbo + oggetto, es. "Elimina movimento". */
  confirmLabel: string;
  tone?: 'danger' | 'primary';
  onConfirm: () => void;
  onCancel: () => void;
}

/** Conferma di un'azione. Il focus parte da "Annulla": un Invio di troppo non conferma. */
export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel,
  tone = 'primary',
  onConfirm,
  onCancel,
}: ConfirmDialogProps): JSX.Element {
  const titleId = useId();
  const descriptionId = useId();
  const cancelRef = useRef<HTMLButtonElement | null>(null);
  const dialogRef = useModalDialog(open, onCancel, cancelRef);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      aria-describedby={description ? descriptionId : undefined}
      className="m-auto w-full max-w-md rounded-card bg-surface p-6 text-foreground backdrop:bg-foreground/40"
    >
      <h2 id={titleId} className="text-lg font-semibold">
        {title}
      </h2>
      {description && (
        <p id={descriptionId} className="mt-2 text-base text-muted-foreground">
          {description}
        </p>
      )}
      <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button ref={cancelRef} variant="secondary" onClick={onCancel}>
          {t('common.actions.cancel')}
        </Button>
        <Button variant={tone === 'danger' ? 'danger' : 'primary'} onClick={onConfirm}>
          {confirmLabel}
        </Button>
      </div>
    </dialog>
  );
}
