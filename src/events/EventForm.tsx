// Modulo "Nuovo evento" / "Modifica evento" (redesign 2b-1e, EVE-02/03): sta nel pannello laterale di EventsView.
import { useRef, useState, type FormEvent, type JSX } from 'react';
import { Button } from '../ui/Button';
import { CONTROL_CLASS, Field } from '../ui/Field';
import { t, type MessageKey } from '../i18n';
import type { AssociationProfile, EventDiscountType, EventItem } from '../types';
import { eventCategoryOptions, validateEvent, type EventFormField, type EventFormValues } from './eventForm';
import { FormGroup, useFocusFirstError } from './formParts';
import type { FormErrors } from './reportForms';

export interface EventFormProps {
  initial: EventFormValues;
  editing: boolean;
  profile: AssociationProfile;
  /** Id del datalist con le diciture di sconto salvate. */
  labelsListId: string;
  onSubmit(v: EventFormValues): void;
  onCancel(): void;
}

const STATUSES: EventItem['status'][] = ['aperto', 'in_corso', 'concluso', 'annullato'];
const DISCOUNTS: EventDiscountType[] = ['none', 'fixed', 'percent'];
const TEXTAREA = `${CONTROL_CLASS} py-2`;

export function EventForm({ initial, editing, profile, labelsListId, onSubmit, onCancel }: EventFormProps): JSX.Element {
  const [v, setV] = useState(initial);
  const [errors, setErrors] = useState<FormErrors<EventFormField>>({});
  const [attempt, setAttempt] = useState(0);
  const formRef = useRef<HTMLFormElement>(null);
  useFocusFirstError(formRef, attempt);

  const set = <K extends keyof EventFormValues>(key: K, value: EventFormValues[K]) => {
    setV((prev) => ({ ...prev, [key]: value }));
    if (key in errors) setErrors((e) => ({ ...e, [key]: undefined }));
  };
  const err = (key: EventFormField) => (errors[key] ? t(errors[key] as MessageKey) : undefined);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const found = validateEvent(v);
    setErrors(found);
    if (Object.keys(found).length > 0) {
      setAttempt((n) => n + 1);
      return;
    }
    onSubmit(v);
  };

  const amount = (key: 'memberPrice' | 'nonMemberPrice' | 'depositDefault', label: MessageKey) => (
    <Field label={t(label)} error={err(key)}>
      {(c) => <input {...c} type="text" inputMode="decimal" className={CONTROL_CLASS} value={v[key]} onChange={(e) => set(key, e.target.value)} />}
    </Field>
  );

  return (
    <form ref={formRef} onSubmit={submit} noValidate className="flex flex-col gap-6">
      <FormGroup title={t('events.eventForm.groups.data')}>
        <Field label={t('events.eventForm.name')} error={err('name')} required>
          {(c) => <input {...c} type="text" className={CONTROL_CLASS} value={v.name} onChange={(e) => set('name', e.target.value)} />}
        </Field>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label={t('events.eventForm.category')}>
            {(c) => (
              <select {...c} className={CONTROL_CLASS} value={v.category} onChange={(e) => set('category', e.target.value)}>
                {eventCategoryOptions(profile, initial.category).map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
            )}
          </Field>
          <Field label={t('events.eventForm.date')}>
            {(c) => <input {...c} type="date" className={CONTROL_CLASS} value={v.date} onChange={(e) => set('date', e.target.value)} />}
          </Field>
          <Field label={t('events.eventForm.status')}>
            {(c) => (
              <select {...c} className={CONTROL_CLASS} value={v.status} onChange={(e) => set('status', e.target.value as EventItem['status'])}>
                {STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {t(`events.eventForm.statuses.${s}`)}
                  </option>
                ))}
              </select>
            )}
          </Field>
          <Field label={t('events.eventForm.location')}>
            {(c) => <input {...c} type="text" className={CONTROL_CLASS} value={v.location} onChange={(e) => set('location', e.target.value)} />}
          </Field>
        </div>
        <Field label={t('events.eventForm.ageGroups')} hint={t('events.eventForm.ageGroupsHint')}>
          {(c) => <input {...c} type="text" className={CONTROL_CLASS} value={v.ageGroups} onChange={(e) => set('ageGroups', e.target.value)} />}
        </Field>
      </FormGroup>

      <FormGroup title={t('events.eventForm.groups.prices')}>
        <div className="grid grid-cols-2 gap-3">
          {amount('memberPrice', 'events.eventForm.memberPrice')}
          {amount('nonMemberPrice', 'events.eventForm.nonMemberPrice')}
          {amount('depositDefault', 'events.eventForm.depositDefault')}
          <Field label={t('events.eventForm.staffCount')} error={err('staffCount')}>
            {(c) => (
              <input {...c} type="text" inputMode="numeric" className={CONTROL_CLASS} value={v.staffCount} onChange={(e) => set('staffCount', e.target.value)} />
            )}
          </Field>
        </div>
      </FormGroup>

      <FormGroup title={t('events.eventForm.groups.discount')}>
        <Field label={t('events.eventForm.discountType')} hint={t('events.eventForm.discountHint')}>
          {(c) => (
            <select {...c} className={CONTROL_CLASS} value={v.discountType} onChange={(e) => set('discountType', e.target.value as EventDiscountType)}>
              {DISCOUNTS.map((d) => (
                <option key={d} value={d}>
                  {t(`events.eventForm.discountTypes.${d}`)}
                </option>
              ))}
            </select>
          )}
        </Field>
        {v.discountType !== 'none' && (
          <div className="grid gap-3 sm:grid-cols-2">
            <Field
              label={t(v.discountType === 'percent' ? 'events.eventForm.discountValuePercent' : 'events.eventForm.discountValueFixed')}
              error={err('discountValue')}
            >
              {(c) => (
                <input {...c} type="text" inputMode="decimal" className={CONTROL_CLASS} value={v.discountValue} onChange={(e) => set('discountValue', e.target.value)} />
              )}
            </Field>
            <Field label={t('events.eventForm.discountLabel')}>
              {(c) => (
                <input {...c} type="text" list={labelsListId} className={CONTROL_CLASS} value={v.discountLabel} onChange={(e) => set('discountLabel', e.target.value)} />
              )}
            </Field>
          </div>
        )}
      </FormGroup>

      <FormGroup title={t('events.eventForm.groups.notes')}>
        <Field label={t('events.eventForm.conditions')} hint={t('events.eventForm.conditionsHint')}>
          {(c) => <textarea {...c} rows={3} className={TEXTAREA} value={v.conditions} onChange={(e) => set('conditions', e.target.value)} />}
        </Field>
        <Field label={t('events.eventForm.notes')}>
          {(c) => <textarea {...c} rows={2} className={TEXTAREA} value={v.notes} onChange={(e) => set('notes', e.target.value)} />}
        </Field>
      </FormGroup>

      <div className="flex flex-wrap justify-end gap-2">
        <Button variant="secondary" onClick={onCancel}>
          {t('common.actions.cancel')}
        </Button>
        <Button id="btn-save-event" type="submit">
          {t(editing ? 'events.eventForm.save' : 'events.eventForm.create')}
        </Button>
      </div>
    </form>
  );
}
