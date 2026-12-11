// Avviso aperto della pagina Oggi (redesign 2b-4, NOT-07…09): descrizione, collegamento, risolto e rimanda.
import { useState, type JSX } from 'react';
import { ArrowRight, CheckCircle2, Clock } from 'lucide-react';
import { Button } from '../ui/Button';
import { CONTROL_CLASS, Field } from '../ui/Field';
import { t } from '../i18n';
import type { NotificationItem } from '../types';
import { addDaysIso } from './overview';

export interface AlertItemProps {
  notification: NotificationItem;
  /** Testo del collegamento diretto; `null` quando l'avviso non porta da nessuna parte. */
  actionLabel: string | null;
  onAction(): void;
  onResolve(note: string): void;
  onPostpone(untilIso: string, note: string): void;
  /** Data di riferimento per "+7 giorni" (di solito oggi). */
  today?: Date;
}

const QUICK_DAYS = [7, 15, 30] as const;

export function AlertItem({
  notification: n,
  actionLabel,
  onAction,
  onResolve,
  onPostpone,
  today = new Date(),
}: AlertItemProps): JSX.Element {
  const [mode, setMode] = useState<'resolve' | 'postpone' | null>(null);
  const [note, setNote] = useState('');
  const [until, setUntil] = useState(() => addDaysIso(7, today));

  const open = (next: 'resolve' | 'postpone') => {
    setMode((current) => (current === next ? null : next));
    setNote('');
  };

  return (
    <div className="flex flex-col gap-3 border-t border-border bg-surface-muted px-4 py-3">
      <p className="break-words text-sm text-foreground">{n.description}</p>
      <div className="flex flex-wrap gap-2">
        {actionLabel && (
          <Button variant="secondary" size="sm" icon={ArrowRight} onClick={onAction}>
            {actionLabel}
          </Button>
        )}
        <Button
          id={`btn-notif-resolve-${n.id}`}
          variant="ghost"
          size="sm"
          icon={CheckCircle2}
          aria-expanded={mode === 'resolve'}
          onClick={() => open('resolve')}
        >
          {t('today.alerts.resolve')}
        </Button>
        <Button
          id={`btn-notif-postpone-${n.id}`}
          variant="ghost"
          size="sm"
          icon={Clock}
          aria-expanded={mode === 'postpone'}
          onClick={() => open('postpone')}
        >
          {t('today.alerts.postpone')}
        </Button>
      </div>

      {mode === 'resolve' && (
        <form
          className="flex flex-col gap-3 rounded-control border border-border bg-surface p-3"
          onSubmit={(e) => {
            e.preventDefault();
            onResolve(note);
          }}
        >
          <Field id={`input-notif-resolve-${n.id}`} label={t('today.alerts.noteLabel')}>
            {(control) => (
              <input
                {...control}
                type="text"
                className={CONTROL_CLASS}
                placeholder={t('today.alerts.notePlaceholder')}
                value={note}
                onChange={(e) => setNote(e.target.value)}
              />
            )}
          </Field>
          <div className="flex flex-wrap gap-2">
            <Button id={`btn-confirm-notif-resolve-${n.id}`} type="submit" size="sm">
              {t('today.alerts.confirmResolve')}
            </Button>
            <Button variant="ghost" size="sm" onClick={() => setMode(null)}>
              {t('today.alerts.close')}
            </Button>
          </div>
        </form>
      )}

      {mode === 'postpone' && (
        <form
          className="flex flex-col gap-3 rounded-control border border-border bg-surface p-3"
          onSubmit={(e) => {
            e.preventDefault();
            if (until) onPostpone(until, note);
          }}
        >
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field id={`input-notif-postpone-date-${n.id}`} label={t('today.alerts.dateLabel')} required>
              {(control) => (
                <input
                  {...control}
                  type="date"
                  className={CONTROL_CLASS}
                  value={until}
                  onChange={(e) => setUntil(e.target.value)}
                />
              )}
            </Field>
            <Field label={t('today.alerts.noteLabel')}>
              {(control) => (
                <input
                  {...control}
                  type="text"
                  className={CONTROL_CLASS}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                />
              )}
            </Field>
          </div>
          <div role="group" aria-label={t('today.alerts.quickLabel')} className="flex flex-wrap gap-2">
            {QUICK_DAYS.map((days) => (
              <Button key={days} variant="secondary" size="sm" onClick={() => setUntil(addDaysIso(days, today))}>
                {t('today.alerts.quick', { days })}
              </Button>
            ))}
          </div>
          <div className="flex flex-wrap gap-2">
            <Button id={`btn-confirm-notif-postpone-${n.id}`} type="submit" size="sm" disabled={!until}>
              {t('today.alerts.confirmPostpone')}
            </Button>
            <Button variant="ghost" size="sm" onClick={() => setMode(null)}>
              {t('today.alerts.close')}
            </Button>
          </div>
        </form>
      )}
    </div>
  );
}
