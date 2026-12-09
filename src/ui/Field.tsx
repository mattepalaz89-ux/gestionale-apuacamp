import { useId, type JSX, type ReactNode } from 'react';
import { AlertCircle } from 'lucide-react';
import { Icon } from './Icon';
import { t } from '../i18n';

export interface FieldControlProps {
  id: string;
  'aria-describedby'?: string;
  'aria-invalid'?: true;
  required?: boolean;
}

export interface FieldProps {
  label: string;
  hint?: string;
  error?: string;
  required?: boolean;
  /** Riceve gli attributi da passare al controllo (input, select, textarea). */
  children: (control: FieldControlProps) => ReactNode;
}

/** Etichetta, suggerimento ed errore collegati al controllo per i lettori di schermo. */
export function Field({ label, hint, error, required, children }: FieldProps): JSX.Element {
  const id = useId();
  const hintId = hint ? `${id}-hint` : undefined;
  const errorId = error ? `${id}-error` : undefined;
  const describedBy = [hintId, errorId].filter(Boolean).join(' ') || undefined;

  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="text-sm font-medium text-foreground">
        {label}
        {required && <span className="ml-1 font-normal text-muted-foreground">({t('common.fields.required')})</span>}
      </label>
      {children({
        id,
        'aria-describedby': describedBy,
        'aria-invalid': error ? true : undefined,
        required: required || undefined,
      })}
      {hint && (
        <p id={hintId} className="text-sm text-muted-foreground">
          {hint}
        </p>
      )}
      {error && (
        <p id={errorId} className="flex items-center gap-1 text-sm text-danger">
          <Icon icon={AlertCircle} tone="danger" />
          {error}
        </p>
      )}
    </div>
  );
}
