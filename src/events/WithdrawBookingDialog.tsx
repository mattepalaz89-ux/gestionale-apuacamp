// Ritiro di un'iscrizione con movimenti in cassa collegati (redesign 2b-1b): una scelta, non una conferma.
import { useId, useRef, type JSX } from 'react';
import { Button } from '../ui/Button';
import { useModalDialog } from '../ui/useModalDialog';
import { t, tPlural } from '../i18n';

export interface WithdrawBookingDialogProps {
  open: boolean;
  childName: string;
  linkedCount: number;
  onKeepTransactions(): void;
  onDeleteTransactions(): void;
  onCancel(): void;
}

/** Il focus parte da "Tienili in cassa": la scelta che non toglie nulla dalla cassa. */
export function WithdrawBookingDialog(props: WithdrawBookingDialogProps): JSX.Element {
  const titleId = useId();
  const descriptionId = useId();
  const keepRef = useRef<HTMLButtonElement | null>(null);
  const dialogRef = useModalDialog(props.open, props.onCancel, keepRef);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      aria-describedby={descriptionId}
      className="m-auto w-full max-w-md rounded-card bg-surface p-6 text-foreground backdrop:bg-foreground/40"
    >
      <h2 id={titleId} className="text-lg font-semibold">
        {t('events.withdraw.title', { name: props.childName })}
      </h2>
      <p id={descriptionId} className="mt-2 text-base text-muted-foreground">
        {tPlural('events.withdraw.linked', props.linkedCount)}
      </p>
      <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button variant="ghost" onClick={props.onCancel}>
          {t('common.actions.cancel')}
        </Button>
        <Button ref={keepRef} variant="secondary" onClick={props.onKeepTransactions}>
          {t('events.withdraw.keep')}
        </Button>
        <Button variant="danger" onClick={props.onDeleteTransactions}>
          {t('events.withdraw.remove')}
        </Button>
      </div>
    </dialog>
  );
}
