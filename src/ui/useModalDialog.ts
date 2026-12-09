import { useEffect, useRef, type RefObject } from 'react';

/**
 * Collega un <dialog> nativo allo stato `open` di React:
 * - apre con showModal() (focus intrappolato, sfondo inerte) e mette il focus su `initialFocus`;
 * - Esc (o qualsiasi chiusura non chiesta dall'app) chiama `onCancel`;
 * - alla chiusura il focus torna all'elemento che aveva il focus prima dell'apertura.
 */
export function useModalDialog(
  open: boolean,
  onCancel: () => void,
  initialFocus?: RefObject<HTMLElement | null>,
): RefObject<HTMLDialogElement | null> {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const returnFocusRef = useRef<HTMLElement | null>(null);
  const openRef = useRef(open);
  const onCancelRef = useRef(onCancel);

  useEffect(() => {
    onCancelRef.current = onCancel;
  });

  useEffect(() => {
    openRef.current = open;
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      returnFocusRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      dialog.showModal();
      initialFocus?.current?.focus();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open, initialFocus]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    // La chiusura nativa (Esc) avviene comunque: lo stato di React si allinea qui.
    const handleClose = () => {
      returnFocusRef.current?.focus();
      returnFocusRef.current = null;
      if (openRef.current) onCancelRef.current();
    };
    dialog.addEventListener('close', handleClose);
    return () => dialog.removeEventListener('close', handleClose);
  }, []);

  return dialogRef;
}
