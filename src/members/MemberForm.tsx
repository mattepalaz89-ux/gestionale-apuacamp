// Modulo "Nuovo socio" / "Modifica socio" (redesign 2b-5c, SOC-02, SOC-21): nel pannello laterale di MembersView.
import { useRef, useState, type FormEvent, type JSX } from 'react';
import { Button } from '../ui/Button';
import { CONTROL_CLASS, Field } from '../ui/Field';
import { t, type MessageKey } from '../i18n';
import type {
  AgeGroup,
  AssociationProfile,
  CardValidityType,
  InsuranceType,
  MemberCardRecord,
  PaymentMethod,
} from '../types';
import { isTessera365Eligible } from '../utils/csvExcelImporter';
import { getInsuranceDisplayLabel } from '../utils/digitalCard';
import { CheckField, FormGroup, useFocusFirstError } from '../events/formParts';
import { COST_METHODS, methodLabel, type FormErrors } from '../events/reportForms';
import {
  validateMemberForm,
  withAdult,
  withIssueDate,
  withValidity,
  type MemberFormField,
  type MemberFormValues,
} from './memberForm';

export interface MemberFormProps {
  initial: MemberFormValues;
  isNew: boolean;
  /** Tessere precedenti del socio (solo in modifica, in sola lettura). */
  history?: MemberCardRecord[];
  ageGroups: { id: string; label: string }[];
  cardTypes: { id: string }[];
  profile: AssociationProfile;
  today: string;
  onSubmit(v: MemberFormValues): void;
  onCancel(): void;
}

type TextKey = {
  [K in keyof MemberFormValues]: MemberFormValues[K] extends string ? K : never;
}[keyof MemberFormValues];

const ERROR_FIELDS: readonly string[] = ['childName', 'cashAmount', 'voucherBalance'] satisfies MemberFormField[];

export function MemberForm(p: MemberFormProps): JSX.Element {
  const [v, setV] = useState(p.initial);
  const [errors, setErrors] = useState<FormErrors<MemberFormField>>({});
  const [attempt, setAttempt] = useState(0);
  const formRef = useRef<HTMLFormElement>(null);
  useFocusFirstError(formRef, attempt);

  const update = (next: MemberFormValues) => setV(next);
  const set = <K extends keyof MemberFormValues>(key: K, value: MemberFormValues[K]) => {
    setV((cur) => ({ ...cur, [key]: value }));
    if (ERROR_FIELDS.includes(key) && errors[key as MemberFormField]) {
      setErrors((e) => ({ ...e, [key]: undefined }));
    }
  };
  const err = (key: MemberFormField) => (errors[key] ? t(errors[key] as MessageKey) : undefined);
  const text = (
    key: TextKey,
    label: MessageKey,
    extra: { type?: string; hint?: MessageKey; upper?: boolean; decimal?: boolean; required?: boolean } = {},
  ) => (
    <Field
      label={t(label)}
      hint={extra.hint ? t(extra.hint) : undefined}
      error={ERROR_FIELDS.includes(key) ? err(key as MemberFormField) : undefined}
      required={extra.required}
    >
      {(c) => (
        <input
          {...c}
          type={extra.type ?? 'text'}
          inputMode={extra.decimal ? 'decimal' : undefined}
          className={extra.upper ? `${CONTROL_CLASS} uppercase` : CONTROL_CLASS}
          value={v[key]}
          onChange={(e) => set(key, extra.upper ? e.target.value.toUpperCase() : e.target.value)}
        />
      )}
    </Field>
  );

  const groups = p.ageGroups.some((g) => g.id === v.group)
    ? p.ageGroups
    : [...p.ageGroups, { id: v.group, label: v.group }];
  const insurances = p.cardTypes.some((c) => c.id === v.insurance)
    ? p.cardTypes
    : [...p.cardTypes, { id: v.insurance }];
  const can365 = isTessera365Eligible(v.issueDate || p.today);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const found = validateMemberForm(v, p.isNew);
    setErrors(found);
    if (Object.keys(found).length > 0) {
      setAttempt((n) => n + 1);
      return;
    }
    p.onSubmit(v);
  };

  return (
    <form ref={formRef} onSubmit={submit} noValidate className="flex flex-col gap-6">
      <FormGroup title={t('members.editor.groups.person')}>
        <div className="flex flex-col gap-1">
          <CheckField
            label={t('members.editor.adult')}
            checked={v.isAdult}
            onChange={(x) => update(withAdult(v, x, p.isNew))}
          />
          <p className="text-sm text-muted-foreground">{t('members.editor.adultHint')}</p>
        </div>
        {text('childName', 'members.editor.childName', { required: true })}
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label={t('members.editor.group')}>
            {(c) => (
              <select
                {...c}
                className={CONTROL_CLASS}
                value={v.group}
                onChange={(e) => set('group', e.target.value as AgeGroup)}
              >
                {groups.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.label}
                  </option>
                ))}
              </select>
            )}
          </Field>
          {text('birthDate', 'members.editor.birthDate', { hint: 'members.editor.birthDateHint' })}
          {text('birthPlace', 'members.editor.birthPlace')}
          {text('childFiscalCode', 'members.editor.fiscalCode', { upper: true })}
        </div>
        {text('childAddress', 'members.editor.address')}
      </FormGroup>

      <FormGroup title={t('members.editor.groups.parent')}>
        {text('parentName', 'members.editor.parentName')}
        {text('parentFiscalCode', 'members.editor.parentFiscalCode', { upper: true })}
        <div className="grid gap-3 sm:grid-cols-2">
          {text('parentPhone', 'members.editor.parentPhone', { type: 'tel' })}
          {text('parentEmail', 'members.editor.parentEmail', { type: 'email' })}
        </div>
      </FormGroup>

      <FormGroup title={t('members.editor.groups.card')}>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label={t('members.editor.insurance')}>
            {(c) => (
              <select
                {...c}
                className={CONTROL_CLASS}
                value={v.insurance}
                onChange={(e) => set('insurance', e.target.value as InsuranceType)}
              >
                {insurances.map((i) => (
                  <option key={i.id} value={i.id}>
                    {getInsuranceDisplayLabel(i.id, p.profile)}
                  </option>
                ))}
              </select>
            )}
          </Field>
          {text('cardNumber', 'members.editor.cardNumber')}
          <Field label={t('members.editor.issueDate')}>
            {(c) => (
              <input
                {...c}
                type="date"
                className={CONTROL_CLASS}
                value={v.issueDate}
                onChange={(e) => update(withIssueDate(v, e.target.value))}
              />
            )}
          </Field>
          <Field label={t('members.editor.validity')}>
            {(c) => (
              <select
                {...c}
                className={CONTROL_CLASS}
                value={v.validity}
                onChange={(e) => update(withValidity(v, e.target.value as CardValidityType, p.today))}
              >
                <option value="solare">{t('members.editor.validitySolar')}</option>
                <option value="tessera_365" disabled={!can365}>
                  {t('members.editor.validity365')}
                </option>
              </select>
            )}
          </Field>
        </div>
        {text('expiryDate', 'members.editor.expiryDate', { hint: 'members.editor.expiryHint' })}
        <CheckField label={t('members.editor.isPaid')} checked={v.isPaid} onChange={(x) => set('isPaid', x)} />
        {p.isNew && v.isPaid && (
          <CheckField
            label={t('members.editor.recordCash')}
            checked={v.recordCash}
            onChange={(x) => set('recordCash', x)}
          />
        )}
        {p.isNew && v.isPaid && v.recordCash && (
          <div className="grid gap-3 sm:grid-cols-2">
            {text('cashAmount', 'members.editor.cashAmount', { decimal: true })}
            <Field label={t('members.editor.method')}>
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
            {text('cashDate', 'members.editor.cashDate', { type: 'date' })}
          </div>
        )}
        {!p.isNew && p.history && p.history.length > 0 && (
          <section className="flex flex-col gap-1">
            <h4 className="text-sm font-medium text-foreground">{t('members.editor.history')}</h4>
            <ul className="flex flex-col gap-1 text-sm text-muted-foreground">
              {p.history.map((h) => (
                <li key={h.id} className="break-words">
                  {t('members.editor.historyItem', {
                    number: h.cardNumber,
                    insurance: getInsuranceDisplayLabel(h.insuranceType, p.profile),
                    validity: t(
                      h.validityType === 'tessera_365' ? 'members.panel.validity365' : 'members.panel.validitySolar',
                    ),
                    date: h.expiryDate,
                  })}
                </li>
              ))}
            </ul>
          </section>
        )}
      </FormGroup>

      <FormGroup title={t('members.editor.groups.other')}>
        <CheckField
          label={t('members.editor.confirmationEmailSent')}
          checked={v.confirmationEmailSent}
          onChange={(x) => set('confirmationEmailSent', x)}
        />
        <CheckField
          label={t('members.editor.signedFormEmailSent')}
          checked={v.signedFormEmailSent}
          onChange={(x) => set('signedFormEmailSent', x)}
        />
        <CheckField
          label={t('members.editor.formSignedAndArchived')}
          checked={v.formSignedAndArchived}
          onChange={(x) => set('formSignedAndArchived', x)}
        />
        {text('allergies', 'members.editor.allergies')}
        {text('notesConditions', 'members.editor.notesConditions')}
        <CheckField
          label={t('members.editor.photoConsent')}
          checked={v.photoConsent}
          onChange={(x) => set('photoConsent', x)}
        />
        <div className="grid gap-3 sm:grid-cols-2">
          {text('voucherBalance', 'members.editor.voucherBalance', {
            decimal: true,
            hint: 'members.editor.voucherHint',
          })}
          {text('voucherNotes', 'members.editor.voucherNotes')}
        </div>
      </FormGroup>

      <div className="flex flex-wrap justify-end gap-2">
        <Button variant="secondary" onClick={p.onCancel}>
          {t('common.actions.cancel')}
        </Button>
        <Button type="submit">{t(p.isNew ? 'members.editor.submitNew' : 'members.editor.submitEdit')}</Button>
      </div>
    </form>
  );
}
