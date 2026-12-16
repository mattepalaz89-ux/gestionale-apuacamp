// Contenuto del pannello «Chiudi l'anno» (redesign 2b-13c, IMP-04): spiega cosa succede con i numeri veri
// e chiede il nuovo anno. È il passaggio deliberato della chiusura (prima: un window.confirm lunghissimo).
import { useRef, useState, type FormEvent, type JSX } from 'react';
import { Archive } from 'lucide-react';
import type { AppState } from '../utils/storage';
import { formatEuro } from '../utils/finance';
import { DRIVE_CATEGORY_FOLDERS } from '../services/googleWorkspace';
import { Button } from '../ui/Button';
import { CONTROL_CLASS, Field } from '../ui/Field';
import { useFocusFirstError } from '../events/formParts';
import { t, type MessageKey } from '../i18n';
import { validateTargetYear, yearClosingSummary } from './yearArchivePage';

export interface CloseYearPanelProps {
  state: AppState;
  googleUserEmail: string | null;
  onConfirm(target: number): void;
  onCancel(): void;
}

export function CloseYearPanel({ state, googleUserEmail, onConfirm, onCancel }: CloseYearPanelProps): JSX.Element {
  const year = state.profile.activeYear;
  const [text, setText] = useState(String(year + 1));
  const [error, setError] = useState<MessageKey | null>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const [attempt, setAttempt] = useState(0);
  useFocusFirstError(formRef, attempt);

  // I numeri seguono l'anno scritto (le Tessere 365 valide dipendono dal nuovo anno); finché non è valido, l'anno dopo.
  const typed = validateTargetYear(text, year) === null ? Number(text.trim()) : year + 1;
  const s = yearClosingSummary(state, typed);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const found = validateTargetYear(text, year);
    setError(found);
    if (found) {
      setAttempt((n) => n + 1);
      return;
    }
    onConfirm(Number(text.trim()));
  };

  return (
    <form ref={formRef} onSubmit={submit} noValidate className="flex flex-col gap-6" data-testid="close-year-form">
      <div className="flex flex-col gap-2">
        <p className="text-base font-medium">{t('settings.year.close.what')}</p>
        <ul className="flex list-disc flex-col gap-2 pl-6 text-base">
          <li>{t('settings.year.close.transactions', { count: s.transactions, year })}</li>
          <li>
            {t('settings.year.close.balance', {
              total: formatEuro(s.total),
              bank: formatEuro(s.bank),
              cash: formatEuro(s.cash),
              target: s.target,
            })}
          </li>
          <li>
            {t('settings.year.close.members', {
              count: s.membersRetained,
              expiring: s.cardsExpiring,
              valid: s.tessera365Valid,
            })}
          </li>
          <li>{t('settings.year.close.backup')}</li>
          {googleUserEmail && (
            <li>{t('settings.year.close.drive', { folder: DRIVE_CATEGORY_FOLDERS.archivio_annualita.folderName })}</li>
          )}
        </ul>
      </div>
      <Field
        id="input-archive-target-year"
        label={t('settings.year.close.target')}
        hint={t('settings.year.close.targetHint')}
        error={error ? t(error) : undefined}
        required
      >
        {(control) => (
          <input
            {...control}
            type="text"
            inputMode="numeric"
            autoComplete="off"
            className={`${CONTROL_CLASS} sm:max-w-40`}
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              if (error) setError(null);
            }}
          />
        )}
      </Field>
      <div className="flex flex-wrap justify-end gap-2">
        <Button variant="secondary" onClick={onCancel}>
          {t('common.actions.cancel')}
        </Button>
        <Button id="btn-archive-fiscal-year" type="submit" icon={Archive}>
          {t('settings.year.close.confirm', { year, target: s.target })}
        </Button>
      </div>
    </form>
  );
}
