// «Sincronizza risposte del modulo» per un evento senza modulo collegato (redesign D-9):
// chiede l'id del Modulo Google in una finestra dell'app, al posto della richiesta del browser.
import { useEffect, useRef, useState, type FormEvent, type JSX } from 'react';
import { RefreshCw } from 'lucide-react';
import { t } from '../i18n';
import { Button } from '../ui/Button';
import { Dialog } from '../ui/Dialog';
import { CONTROL_CLASS, Field } from '../ui/Field';
import { formIdFromInput } from './formId';

export interface FormIdDialogProps {
  open: boolean;
  eventName: string;
  onConfirm: (formId: string) => void;
  onCancel: () => void;
}

export function FormIdDialog({ open, eventName, onConfirm, onCancel }: FormIdDialogProps): JSX.Element {
  const [value, setValue] = useState('');
  const [error, setError] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setValue('');
      setError(false);
    }
  }, [open]);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const formId = formIdFromInput(value);
    if (!formId) {
      setError(true);
      inputRef.current?.focus();
      return;
    }
    onConfirm(formId);
  };

  return (
    <Dialog
      open={open}
      title={t('events.formId.title', { name: eventName })}
      onClose={onCancel}
      initialFocusRef={inputRef}
    >
      <form noValidate onSubmit={submit} className="flex flex-col gap-3">
        <p className="text-muted-foreground">{t('events.formId.text')}</p>
        <Field
          label={t('events.formId.label')}
          hint={t('events.formId.hint')}
          error={error ? t('events.formId.error') : undefined}
          required
        >
          {(control) => (
            <input
              {...control}
              ref={inputRef}
              className={CONTROL_CLASS}
              value={value}
              autoComplete="off"
              onChange={(e) => {
                setValue(e.target.value);
                if (error) setError(false);
              }}
            />
          )}
        </Field>
        <div className="mt-3 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button type="button" variant="secondary" onClick={onCancel}>
            {t('common.actions.cancel')}
          </Button>
          <Button type="submit" icon={RefreshCw}>
            {t('events.formId.confirm')}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
