// "Modifica tessera" / "Assegna numero" (redesign 2b-6a, scelta 8, TES-05, 06): pannello laterale con gli stessi
// campi della finestra di prima; la scadenza si ricalcola ma si può scrivere a mano.
import { useRef, useState, type FormEvent, type JSX } from 'react';
import { Button } from '../ui/Button';
import { CONTROL_CLASS, Field } from '../ui/Field';
import { t, type MessageKey } from '../i18n';
import type { AssociationProfile, CardValidityType, InsuranceType, Member, PaymentMethod } from '../types';
import { isTessera365Eligible } from '../utils/csvExcelImporter';
import { getInsuranceDisplayLabel } from '../utils/digitalCard';
import { pendingCardNumberLabel } from '../utils/affiliation';
import { CheckField, FormGroup, useFocusFirstError } from '../events/formParts';
import { COST_METHODS, methodLabel, type FormErrors } from '../events/reportForms';
import {
  validateCardEdit,
  withCardIssueDate,
  withCardValidity,
  type CardEditField,
  type CardEditValues,
} from './cardEdit';

export interface CardEditFormProps {
  member: Member;
  initial: CardEditValues;
  cardTypes: { id: string }[];
  profile: AssociationProfile;
  onSubmit(v: CardEditValues): void;
  onCancel(): void;
}

export function CardEditForm({
  member,
  initial,
  cardTypes,
  profile,
  onSubmit,
  onCancel,
}: CardEditFormProps): JSX.Element {
  const [v, setV] = useState(initial);
  const [errors, setErrors] = useState<FormErrors<CardEditField>>({});
  const [attempt, setAttempt] = useState(0);
  const formRef = useRef<HTMLFormElement>(null);
  useFocusFirstError(formRef, attempt);

  const set = <K extends keyof CardEditValues>(key: K, value: CardEditValues[K]) => {
    setV((cur) => ({ ...cur, [key]: value }));
    const field = key === 'issueDate' || key === 'amount' ? (key as CardEditField) : null;
    if (field && errors[field]) setErrors((e) => ({ ...e, [field]: undefined }));
  };
  const err = (key: CardEditField) => (errors[key] ? t(errors[key] as MessageKey) : undefined);
  const insurances = cardTypes.some((c) => c.id === v.insurance) ? cardTypes : [...cardTypes, { id: v.insurance }];

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const found = validateCardEdit(v);
    setErrors(found);
    if (Object.keys(found).length > 0) {
      setAttempt((n) => n + 1);
      return;
    }
    onSubmit(v);
  };

  return (
    <form ref={formRef} onSubmit={submit} noValidate className="flex flex-col gap-6">
      <p className="break-words text-sm text-muted-foreground">
        {t('cards.edit.parent', { name: member.parentName || '—' })}
      </p>

      <FormGroup title={t('cards.edit.groups.card')}>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field
            label={t('cards.edit.cardNumber')}
            hint={t('members.renew.cardNumberHint', { pending: pendingCardNumberLabel(profile) })}
          >
            {(c) => (
              <input
                {...c}
                type="text"
                className={CONTROL_CLASS}
                value={v.cardNumber}
                onChange={(e) => set('cardNumber', e.target.value)}
              />
            )}
          </Field>
          <Field label={t('members.renew.insurance')}>
            {(c) => (
              <select
                {...c}
                className={CONTROL_CLASS}
                value={v.insurance}
                onChange={(e) => set('insurance', e.target.value as InsuranceType)}
              >
                {insurances.map((i) => (
                  <option key={i.id} value={i.id}>
                    {getInsuranceDisplayLabel(i.id, profile)}
                  </option>
                ))}
              </select>
            )}
          </Field>
          <Field label={t('members.renew.issueDate')} error={err('issueDate')} required>
            {(c) => (
              <input
                {...c}
                type="date"
                className={CONTROL_CLASS}
                value={v.issueDate}
                onChange={(e) => {
                  setV(withCardIssueDate(v, e.target.value));
                  if (errors.issueDate) setErrors((x) => ({ ...x, issueDate: undefined }));
                }}
              />
            )}
          </Field>
          <Field label={t('members.renew.validity')}>
            {(c) => (
              <select
                {...c}
                className={CONTROL_CLASS}
                value={v.validity}
                onChange={(e) => setV(withCardValidity(v, e.target.value as CardValidityType))}
              >
                <option value="solare">{t('members.renew.validitySolar')}</option>
                <option value="tessera_365" disabled={!isTessera365Eligible(v.issueDate)}>
                  {t('members.renew.validity365')}
                </option>
              </select>
            )}
          </Field>
        </div>
        <Field label={t('cards.edit.expiry')} hint={t('cards.edit.expiryHint')}>
          {(c) => (
            <input
              {...c}
              type="text"
              className={CONTROL_CLASS}
              value={v.expiryDate}
              onChange={(e) => set('expiryDate', e.target.value)}
            />
          )}
        </Field>
        {member.membershipCardNumber && (
          <CheckField
            label={t('cards.edit.archivePrevious', { number: member.membershipCardNumber })}
            checked={v.archivePrevious}
            onChange={(x) => set('archivePrevious', x)}
          />
        )}
      </FormGroup>

      <FormGroup title={t('cards.edit.groups.payment')}>
        <CheckField label={t('members.renew.isPaid')} checked={v.isPaid} onChange={(x) => set('isPaid', x)} />
        {v.isPaid && (
          <CheckField
            label={t('cards.edit.recordCash')}
            checked={v.recordCash}
            onChange={(x) => set('recordCash', x)}
          />
        )}
        {v.isPaid && v.recordCash && (
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label={t('members.renew.amount')} error={err('amount')}>
              {(c) => (
                <input
                  {...c}
                  type="text"
                  inputMode="decimal"
                  className={CONTROL_CLASS}
                  value={v.amount}
                  onChange={(e) => set('amount', e.target.value)}
                />
              )}
            </Field>
            <Field label={t('members.renew.method')}>
              {(c) => (
                <select
                  {...c}
                  className={CONTROL_CLASS}
                  value={v.method}
                  onChange={(e) => set('method', e.target.value as PaymentMethod)}
                >
                  {COST_METHODS.map((m) => (
                    <option key={m} value={m}>
                      {t(methodLabel(m))}
                    </option>
                  ))}
                </select>
              )}
            </Field>
            <Field label={t('members.renew.cashDate')}>
              {(c) => (
                <input
                  {...c}
                  type="date"
                  className={CONTROL_CLASS}
                  value={v.cashDate}
                  onChange={(e) => set('cashDate', e.target.value)}
                />
              )}
            </Field>
          </div>
        )}
      </FormGroup>

      <div className="flex flex-wrap justify-end gap-2">
        <Button variant="secondary" onClick={onCancel}>
          {t('common.actions.cancel')}
        </Button>
        <Button type="submit">{t('cards.edit.submit')}</Button>
      </div>
    </form>
  );
}
