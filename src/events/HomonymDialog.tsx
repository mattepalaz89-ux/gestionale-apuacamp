// Iscrizione importata con più soci omonimi in anagrafica: a quale collegarla? (redesign 2b-1f, EVE-32)
import { useId, type JSX } from 'react';
import { Button } from '../ui/Button';
import { useModalDialog } from '../ui/useModalDialog';
import { t } from '../i18n';
import type { Member } from '../types';
import { formatEventDate } from './format';

export interface HomonymDialogProps {
  item: { childName: string; candidates: Member[] } | null;
  /** Posizione nella coda delle iscrizioni da collegare (da 1). */
  position: number;
  total: number;
  onLink(m: Member): void;
  onSkip(): void;
}

const orDash = (s?: string): string => (s && s.trim() ? s : '–');

export function HomonymDialog({ item, position, total, onLink, onSkip }: HomonymDialogProps): JSX.Element {
  const titleId = useId();
  const descriptionId = useId();
  const dialogRef = useModalDialog(item !== null, onSkip);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      aria-describedby={descriptionId}
      className="m-auto w-full max-w-lg rounded-card bg-surface p-6 text-foreground backdrop:bg-foreground/40"
    >
      {item && (
        <>
          {total > 1 && <p className="text-sm text-muted-foreground">{t('events.homonyms.position', { n: position, total })}</p>}
          <h2 id={titleId} className="break-words text-lg font-semibold">
            {t('events.homonyms.title', { name: item.childName })}
          </h2>
          <p id={descriptionId} className="mt-2 text-base text-muted-foreground">
            {t('events.homonyms.description')}
          </p>
          <ul className="mt-4 flex flex-col gap-3">
            {item.candidates.map((m) => (
              <li key={m.id} className="flex flex-col items-start gap-2 rounded-control border border-border p-3">
                <p className="min-w-0 max-w-full break-words text-sm text-muted-foreground">
                  {t('events.homonyms.candidate', {
                    birth: m.birthDate?.trim() ? formatEventDate(m.birthDate) : '–',
                    parent: orDash(m.parentName),
                    card: orDash(m.membershipCardNumber),
                    fiscal: orDash(m.childFiscalCode),
                  })}
                </p>
                <Button variant="secondary" onClick={() => onLink(m)}>
                  {t('events.homonyms.link', { name: m.childName })}
                </Button>
              </li>
            ))}
          </ul>
          <div className="mt-6 flex justify-end">
            <Button variant="ghost" onClick={onSkip}>
              {t('events.homonyms.skip')}
            </Button>
          </div>
        </>
      )}
    </dialog>
  );
}
