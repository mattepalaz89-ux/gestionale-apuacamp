// Pannelli di Scadenze (redesign 2b-8): una sola finestra per nuova e modifica (T6, SCA-03/08, NOT-03),
// «Fatta, con una nota» (SCA-06), «Rimanda» (SCA-07), «Linea del tempo» (SCA-02).
import { useRef, useState, type FormEvent, type JSX } from 'react';
import type { CriticalDeadlineItem } from '../types';
import { Button } from '../ui/Button';
import { CONTROL_CLASS, Field } from '../ui/Field';
import { t, tPlural } from '../i18n';
import { useFocusFirstError } from '../events/formParts';
import { formatIsoToDisplay } from '../utils/dates';
import {
  DEADLINE_CATEGORY_IDS,
  SIMULATION_PRESETS,
  validateDeadlineForm,
  type DeadlineForm,
  type DeadlineFormErrors,
  type SimulationPreset,
} from './deadlinesPage';

function Actions({ submitId, submitLabel, onCancel }: { submitId: string; submitLabel: string; onCancel(): void }) {
  return (
    <div className="flex flex-wrap justify-end gap-2">
      <Button variant="secondary" onClick={onCancel}>
        {t('common.actions.close')}
      </Button>
      <Button id={submitId} type="submit">
        {submitLabel}
      </Button>
    </div>
  );
}

export function DeadlineFormPanel({
  initial,
  isNew,
  isProposed,
  onSubmit,
  onCancel,
}: {
  initial: DeadlineForm;
  isNew: boolean;
  isProposed: boolean;
  onSubmit(form: DeadlineForm): void;
  onCancel(): void;
}): JSX.Element {
  const [form, setForm] = useState(initial);
  const [errors, setErrors] = useState<DeadlineFormErrors>({});
  const [attempt, setAttempt] = useState(0);
  const formRef = useRef<HTMLFormElement>(null);
  useFocusFirstError(formRef, attempt);
  const set = <K extends keyof DeadlineForm>(key: K, value: DeadlineForm[K]) => {
    setForm((f) => ({ ...f, [key]: value }));
    if (key in errors) setErrors((e) => ({ ...e, [key]: undefined }));
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const found = validateDeadlineForm(form);
    setErrors(found);
    if (Object.keys(found).length > 0) {
      setAttempt((n) => n + 1);
      return;
    }
    onSubmit(form);
  };
  const isGrant = form.category === 'bandi_contributi';
  return (
    <form ref={formRef} onSubmit={submit} noValidate className="flex flex-col gap-6">
      {isProposed && <p className="text-sm text-muted-foreground">{t('deadlines.form.proposedHint')}</p>}
      {!isProposed && (
        <Field id="select-custom-deadline-category" label={t('deadlines.form.category')}>
          {(c) => (
            <select
              {...c}
              className={CONTROL_CLASS}
              value={form.category}
              onChange={(e) => set('category', e.target.value as DeadlineForm['category'])}
            >
              {DEADLINE_CATEGORY_IDS.map((id) => (
                <option key={id} value={id}>
                  {t(`deadlines.categories.${id}`)}
                </option>
              ))}
            </select>
          )}
        </Field>
      )}
      <Field
        id="input-custom-deadline-title"
        label={t('deadlines.form.title')}
        error={errors.title && t(errors.title)}
        required
      >
        {(c) => (
          <input
            {...c}
            type="text"
            className={CONTROL_CLASS}
            value={form.title}
            onChange={(e) => set('title', e.target.value)}
          />
        )}
      </Field>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Field
          id="input-custom-deadline-date"
          label={t('deadlines.form.dueDate')}
          error={errors.dueDate && t(errors.dueDate)}
          required
        >
          {(c) => (
            <input
              {...c}
              type="date"
              className={CONTROL_CLASS}
              value={form.dueDate}
              onChange={(e) => set('dueDate', e.target.value)}
            />
          )}
        </Field>
        <Field
          id="input-custom-deadline-recurrence"
          label={t('deadlines.form.recurrence')}
          hint={t('deadlines.form.recurrenceHint')}
        >
          {(c) => (
            <input
              {...c}
              type="text"
              className={CONTROL_CLASS}
              value={form.recurrenceLabel}
              onChange={(e) => set('recurrenceLabel', e.target.value)}
            />
          )}
        </Field>
      </div>
      {isNew && isGrant && (
        <div className="flex flex-col gap-4 rounded-card border border-border bg-surface-muted p-4">
          <label className="flex min-h-11 items-center gap-3 text-sm font-medium">
            <input
              id="checkbox-custom-deadline-create-grant"
              type="checkbox"
              className="size-4 accent-primary"
              checked={form.createGrant}
              onChange={(e) => set('createGrant', e.target.checked)}
            />
            {t('deadlines.form.createGrant')}
          </label>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field id="input-custom-deadline-promoter" label={t('deadlines.form.promoter')}>
              {(c) => (
                <input
                  {...c}
                  type="text"
                  className={CONTROL_CLASS}
                  value={form.promoter}
                  onChange={(e) => set('promoter', e.target.value)}
                />
              )}
            </Field>
            <Field
              id="input-custom-deadline-amount"
              label={t('deadlines.form.amount')}
              error={errors.amount && t(errors.amount)}
            >
              {(c) => (
                <input
                  {...c}
                  type="text"
                  inputMode="decimal"
                  className={CONTROL_CLASS}
                  value={form.amount}
                  onChange={(e) => set('amount', e.target.value)}
                />
              )}
            </Field>
          </div>
        </div>
      )}
      <Field id="textarea-custom-deadline-desc" label={t('deadlines.form.description')}>
        {(c) => (
          <textarea
            {...c}
            rows={3}
            className={CONTROL_CLASS}
            value={form.description}
            onChange={(e) => set('description', e.target.value)}
          />
        )}
      </Field>
      <Actions submitId="btn-save-custom-deadline" submitLabel={t('deadlines.form.save')} onCancel={onCancel} />
    </form>
  );
}

export function ResolveDeadlineForm({
  onSubmit,
  onCancel,
}: {
  onSubmit(note: string): void;
  onCancel(): void;
}): JSX.Element {
  const [note, setNote] = useState('');
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit(note);
      }}
      className="flex flex-col gap-6"
    >
      <Field
        id="input-deadline-resolve-note"
        label={t('deadlines.resolve.note')}
        hint={t('deadlines.resolve.noteHint')}
      >
        {(c) => (
          <textarea {...c} rows={3} className={CONTROL_CLASS} value={note} onChange={(e) => setNote(e.target.value)} />
        )}
      </Field>
      <Actions submitId="btn-deadline-resolve-save" submitLabel={t('deadlines.resolve.save')} onCancel={onCancel} />
    </form>
  );
}

/** Data ISO spostata di `days` giorni, senza problemi di ora legale. */
export function shiftIso(iso: string, days: number): string {
  const [y, m, d] = iso.split('-').map(Number);
  const date = new Date(Date.UTC(y, m - 1, d + days));
  return date.toISOString().slice(0, 10);
}

export function PostponeDeadlineForm({
  item,
  today,
  onSubmit,
  onCancel,
}: {
  item: CriticalDeadlineItem;
  today: string;
  onSubmit(date: string, note: string): void;
  onCancel(): void;
}): JSX.Element {
  const base = item.dueDate > today ? item.dueDate : today;
  const [date, setDate] = useState(shiftIso(base, 7));
  const [note, setNote] = useState('');
  const [error, setError] = useState(false);
  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        if (!date) {
          setError(true);
          return;
        }
        onSubmit(date, note);
      }}
      className="flex flex-col gap-6"
    >
      <Field
        id="input-deadline-postpone-date"
        label={t('deadlines.postpone.date')}
        error={error ? t('deadlines.form.dateError') : undefined}
        required
      >
        {(c) => (
          <input
            {...c}
            type="date"
            className={CONTROL_CLASS}
            value={date}
            onChange={(e) => {
              setDate(e.target.value);
              if (e.target.value) setError(false);
            }}
          />
        )}
      </Field>
      <div className="flex flex-wrap gap-2">
        <Button variant="secondary" onClick={() => setDate(shiftIso(base, 7))}>
          {t('deadlines.postpone.plus7')}
        </Button>
        <Button variant="secondary" onClick={() => setDate(shiftIso(base, 30))}>
          {t('deadlines.postpone.plus30')}
        </Button>
      </div>
      <Field id="input-deadline-postpone-note" label={t('deadlines.postpone.note')}>
        {(c) => (
          <input {...c} type="text" className={CONTROL_CLASS} value={note} onChange={(e) => setNote(e.target.value)} />
        )}
      </Field>
      <Actions submitId="btn-deadline-postpone-save" submitLabel={t('deadlines.postpone.save')} onCancel={onCancel} />
    </form>
  );
}

const MONTHS = ['Gen', 'Feb', 'Mar', 'Apr', 'Mag', 'Giu', 'Lug', 'Ago', 'Set', 'Ott', 'Nov', 'Dic'];

/** Linea del tempo (SCA-02): avanzamento dell'anno, scadenze per mese e data simulata. */
export function DeadlinesTimeline({
  year,
  percent,
  items,
  preset,
  onPreset,
}: {
  year: number;
  percent: number;
  items: CriticalDeadlineItem[];
  preset: SimulationPreset;
  onPreset(p: SimulationPreset): void;
}): JSX.Element {
  const byMonth = MONTHS.map((label, i) => ({
    label,
    items: items.filter((d) => Number(d.dueDate.slice(5, 7)) === i + 1 && Number(d.dueDate.slice(0, 4)) === year),
  }));
  return (
    <div className="flex flex-col gap-6" data-testid="deadlines-timeline">
      <div className="flex flex-col gap-2">
        <p className="text-sm font-medium">{t('deadlines.timeline.year', { year, percent })}</p>
        <div
          role="progressbar"
          aria-label={t('deadlines.timeline.year', { year, percent })}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={percent}
          className="h-2 w-full overflow-hidden rounded-control bg-surface-muted"
        >
          <div className="h-full bg-primary" style={{ width: `${percent}%` }} />
        </div>
      </div>
      <Field id="select-deadlines-simulation" label={t('deadlines.timeline.preset')}>
        {(c) => (
          <select
            {...c}
            className={CONTROL_CLASS}
            value={preset}
            onChange={(e) => onPreset(e.target.value as SimulationPreset)}
          >
            {SIMULATION_PRESETS.map((p) => (
              <option key={p} value={p}>
                {t(`deadlines.timeline.presets.${p}`)}
              </option>
            ))}
          </select>
        )}
      </Field>
      <section className="flex flex-col gap-2">
        <h3 className="text-base font-semibold">{t('deadlines.timeline.months')}</h3>
        <ul className="flex flex-col divide-y divide-border rounded-card border border-border">
          {byMonth.map((m) => (
            <li key={m.label} className="flex gap-3 p-3 text-sm">
              <span className="w-12 shrink-0 font-medium">{m.label}</span>
              <span className="min-w-0 text-muted-foreground">
                {m.items.length === 0
                  ? t('deadlines.timeline.none')
                  : m.items.map((d) => `${formatIsoToDisplay(d.dueDate)} ${d.title}`).join(' · ')}
              </span>
            </li>
          ))}
        </ul>
      </section>
      <p className="text-sm text-muted-foreground">
        {tPlural('deadlines.summary.done', items.filter((d) => d.isCompleted).length)}
      </p>
    </div>
  );
}
