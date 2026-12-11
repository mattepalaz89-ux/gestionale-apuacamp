// Tessera dall'iscrizione (redesign 2b-1f, EVE-25): modulo nel pannello laterale di EventsView.
import { useRef, useState, type FormEvent, type JSX } from 'react';
import { Button } from '../ui/Button';
import { CONTROL_CLASS, Field } from '../ui/Field';
import { t, type MessageKey } from '../i18n';
import type { AgeGroup, AssociationProfile, CardValidityType, InsuranceType, PaymentMethod } from '../types';
import { isTessera365Eligible } from '../utils/csvExcelImporter';
import { getInsuranceDisplayLabel } from '../utils/digitalCard';
import { validateCard, withIssueDate, withValidity, type CardFormField, type CardFormValues } from './cardForm';
import { CheckField, FormGroup, useFocusFirstError } from './formParts';
import { COST_METHODS, methodLabel, type FormErrors } from './reportForms';

export interface MemberCardFormProps {
  initial: CardFormValues;
  /** Il socio è già in anagrafica (si aggiorna) oppure va aggiunto. */
  existing: boolean;
  profile: AssociationProfile;
  onSubmit(v: CardFormValues): void;
  onCancel(): void;
}

const AGE_GROUPS = ['3-6', '6-11', '11-14'] as const;
const INSURANCES: InsuranceType[] = ['Gold', 'Platinum', 'Summer', 'Base'];

export function MemberCardForm({ initial, existing, profile, onSubmit, onCancel }: MemberCardFormProps): JSX.Element {
  const [v, setV] = useState(initial);
  const [errors, setErrors] = useState<FormErrors<CardFormField>>({});
  const [attempt, setAttempt] = useState(0);
  const formRef = useRef<HTMLFormElement>(null);
  useFocusFirstError(formRef, attempt);

  const update = (next: CardFormValues, changed?: CardFormField) => {
    setV(next);
    if (changed && errors[changed]) setErrors((e) => ({ ...e, [changed]: undefined }));
  };
  const set = <K extends keyof CardFormValues>(key: K, value: CardFormValues[K]) =>
    update({ ...v, [key]: value }, key === 'childName' || key === 'cardAmount' ? key : undefined);
  const err = (key: CardFormField) => (errors[key] ? t(errors[key] as MessageKey) : undefined);
  const text = (key: keyof CardFormValues, label: MessageKey, extra: { type?: string; hint?: MessageKey } = {}) => (
    <Field label={t(label)} hint={extra.hint ? t(extra.hint) : undefined}>
      {(c) => (
        <input
          {...c}
          type={extra.type ?? 'text'}
          className={CONTROL_CLASS}
          value={v[key] as string}
          onChange={(e) => set(key, e.target.value as never)}
        />
      )}
    </Field>
  );

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const found = validateCard(v);
    setErrors(found);
    if (Object.keys(found).length > 0) {
      setAttempt((n) => n + 1);
      return;
    }
    onSubmit(v);
  };

  return (
    <form ref={formRef} onSubmit={submit} noValidate className="flex flex-col gap-6">
      <p className="text-sm text-muted-foreground">{t(existing ? 'events.cardForm.existing' : 'events.cardForm.newMember')}</p>

      <FormGroup title={t('events.cardForm.groups.person')}>
        <Field label={t('events.cardForm.childName')} error={err('childName')} required>
          {(c) => <input {...c} type="text" className={CONTROL_CLASS} value={v.childName} onChange={(e) => set('childName', e.target.value)} />}
        </Field>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label={t('events.cardForm.group')}>
            {(c) => (
              <select {...c} className={CONTROL_CLASS} value={v.group} onChange={(e) => set('group', e.target.value as AgeGroup)}>
                {AGE_GROUPS.map((g) => (
                  <option key={g} value={g}>
                    {t(`events.cardForm.ageGroups.${g}`)}
                  </option>
                ))}
              </select>
            )}
          </Field>
          {text('birthDate', 'events.cardForm.birthDate', { hint: 'events.cardForm.birthDateHint' })}
          {text('birthPlace', 'events.cardForm.birthPlace')}
          <Field label={t('events.cardForm.fiscalCode')}>
            {(c) => (
              <input
                {...c}
                type="text"
                className={`${CONTROL_CLASS} uppercase`}
                value={v.childFiscalCode}
                onChange={(e) => set('childFiscalCode', e.target.value.toUpperCase())}
              />
            )}
          </Field>
        </div>
        {text('parentName', 'events.cardForm.parentName')}
        <div className="grid gap-3 sm:grid-cols-2">
          {text('parentPhone', 'events.cardForm.parentPhone', { type: 'tel' })}
          {text('parentEmail', 'events.cardForm.parentEmail', { type: 'email' })}
        </div>
      </FormGroup>

      <FormGroup title={t('events.cardForm.groups.card')}>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field id="input-event-sync-card-number" label={t('events.cardForm.cardNumber')} hint={t('events.cardForm.cardNumberHint')}>
            {(c) => <input {...c} type="text" className={CONTROL_CLASS} value={v.cardNumber} onChange={(e) => set('cardNumber', e.target.value)} />}
          </Field>
          <Field label={t('events.cardForm.insurance')}>
            {(c) => (
              <select {...c} className={CONTROL_CLASS} value={v.insurance} onChange={(e) => set('insurance', e.target.value as InsuranceType)}>
                {INSURANCES.map((i) => (
                  <option key={i} value={i}>
                    {getInsuranceDisplayLabel(i, profile)}
                  </option>
                ))}
              </select>
            )}
          </Field>
          <Field label={t('events.cardForm.issueDate')}>
            {(c) => <input {...c} type="date" className={CONTROL_CLASS} value={v.issueDate} onChange={(e) => update(withIssueDate(v, e.target.value))} />}
          </Field>
          <Field label={t('events.cardForm.validity')}>
            {(c) => (
              <select {...c} className={CONTROL_CLASS} value={v.validity} onChange={(e) => update(withValidity(v, e.target.value as CardValidityType))}>
                <option value="solare">{t('events.cardForm.validitySolare')}</option>
                <option value="tessera_365" disabled={!isTessera365Eligible(v.issueDate)}>
                  {t('events.cardForm.validity365')}
                </option>
              </select>
            )}
          </Field>
          {text('expiryDate', 'events.cardForm.expiryDate')}
        </div>
        <CheckField label={t('events.cardForm.cardPaid')} checked={v.cardPaid} onChange={(x) => set('cardPaid', x)} />
        {v.cardPaid && <CheckField label={t('events.cardForm.recordCash')} checked={v.recordCash} onChange={(x) => set('recordCash', x)} />}
        {v.cardPaid && v.recordCash && (
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label={t('events.cardForm.cardAmount')} error={err('cardAmount')}>
              {(c) => (
                <input
                  {...c}
                  type="text"
                  inputMode="decimal"
                  className={CONTROL_CLASS}
                  value={v.cardAmount}
                  onChange={(e) => set('cardAmount', e.target.value)}
                />
              )}
            </Field>
            <Field label={t('events.cardForm.method')}>
              {(c) => (
                <select {...c} className={CONTROL_CLASS} value={v.method} onChange={(e) => set('method', e.target.value as PaymentMethod)}>
                  {COST_METHODS.map((m) => (
                    <option key={m} value={m}>
                      {t(methodLabel(m))}
                    </option>
                  ))}
                </select>
              )}
            </Field>
            {text('cashDate', 'events.cardForm.cashDate', { type: 'date' })}
          </div>
        )}
      </FormGroup>

      <FormGroup title={t('events.cardForm.groups.health')}>
        {text('allergies', 'events.cardForm.allergies')}
        {text('notesConditions', 'events.cardForm.notesConditions')}
        <CheckField label={t('events.cardForm.photoConsent')} checked={v.photoConsent} onChange={(x) => set('photoConsent', x)} />
      </FormGroup>

      <div className="flex flex-wrap justify-end gap-2">
        <Button variant="secondary" onClick={onCancel}>
          {t('common.actions.cancel')}
        </Button>
        <Button id="btn-confirm-event-member-sync" type="submit">
          {t(existing ? 'events.cardForm.submitExisting' : 'events.cardForm.submitNew')}
        </Button>
      </div>
    </form>
  );
}
