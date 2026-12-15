// Pannelli di Assemblee e cariche (redesign 2b-10): carica nuova o da modificare/rinnovare (ASS-02),
// assemblea da pianificare (ASS-03).
import { useRef, useState, type FormEvent, type JSX } from 'react';
import { Button } from '../ui/Button';
import { CONTROL_CLASS, Field } from '../ui/Field';
import { t } from '../i18n';
import { useFocusFirstError } from '../events/formParts';
import {
  ASSEMBLY_TYPES,
  changeAssemblyYear,
  ROLE_CATEGORY_IDS,
  validateAssemblyForm,
  validateRoleForm,
  type AssemblyForm,
  type AssemblyFormErrors,
  type RoleForm,
  type RoleFormErrors,
} from './governancePage';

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

function useErrorFocus() {
  const formRef = useRef<HTMLFormElement>(null);
  const [attempt, setAttempt] = useState(0);
  useFocusFirstError(formRef, attempt);
  return { formRef, retry: () => setAttempt((n) => n + 1) };
}

export function RoleFormPanel({
  initial,
  onSubmit,
  onCancel,
}: {
  initial: RoleForm;
  onSubmit(form: RoleForm): void;
  onCancel(): void;
}): JSX.Element {
  const [form, setForm] = useState(initial);
  const [errors, setErrors] = useState<RoleFormErrors>({});
  const { formRef, retry } = useErrorFocus();
  const set = <K extends keyof RoleForm>(key: K, value: RoleForm[K]) => {
    setForm((f) => ({ ...f, [key]: value }));
    if (key in errors) setErrors((e) => ({ ...e, [key]: undefined }));
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const found = validateRoleForm(form);
    setErrors(found);
    if (Object.keys(found).length > 0) return retry();
    onSubmit(form);
  };
  const input = (
    key: Exclude<keyof RoleForm, 'category'>,
    id: string,
    label: string,
    opts: { type?: string; required?: boolean; hint?: string } = {},
  ) => (
    <Field
      id={id}
      label={label}
      hint={opts.hint}
      required={opts.required}
      error={errors[key as keyof RoleFormErrors] && t(errors[key as keyof RoleFormErrors]!)}
    >
      {(c) => (
        <input
          {...c}
          type={opts.type ?? 'text'}
          className={CONTROL_CLASS}
          value={form[key]}
          onChange={(e) => set(key, e.target.value)}
        />
      )}
    </Field>
  );
  return (
    <form ref={formRef} onSubmit={submit} noValidate className="flex flex-col gap-6">
      {input('title', 'input-role-title', t('governance.roleForm.title'), {
        required: true,
        hint: t('governance.roleForm.titleHint'),
      })}
      <Field id="select-role-category" label={t('governance.roleForm.category')}>
        {(c) => (
          <select
            {...c}
            className={CONTROL_CLASS}
            value={form.category}
            onChange={(e) => set('category', e.target.value as RoleForm['category'])}
          >
            {ROLE_CATEGORY_IDS.map((id) => (
              <option key={id} value={id}>
                {t(`governance.categories.${id}`)}
              </option>
            ))}
          </select>
        )}
      </Field>
      {input('personName', 'input-role-person', t('governance.roleForm.person'), { required: true })}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        {input('phone', 'input-role-phone', t('governance.roleForm.phone'), { type: 'tel' })}
        {input('email', 'input-role-email', t('governance.roleForm.email'), { type: 'email' })}
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        {input('appointmentDate', 'input-role-appointment', t('governance.roleForm.appointment'), {
          type: 'date',
          required: true,
        })}
        {input('expiryDate', 'input-role-expiry', t('governance.roleForm.expiry'), { type: 'date', required: true })}
      </div>
      <Field id="textarea-role-notes" label={t('governance.roleForm.notes')}>
        {(c) => (
          <textarea
            {...c}
            rows={3}
            className={CONTROL_CLASS}
            value={form.notes}
            onChange={(e) => set('notes', e.target.value)}
          />
        )}
      </Field>
      <Actions submitId="btn-role-save" submitLabel={t('governance.roleForm.save')} onCancel={onCancel} />
    </form>
  );
}

export function AssemblyFormPanel({
  initial,
  onSubmit,
  onCancel,
}: {
  initial: AssemblyForm;
  onSubmit(form: AssemblyForm): void;
  onCancel(): void;
}): JSX.Element {
  const [form, setForm] = useState(initial);
  const [errors, setErrors] = useState<AssemblyFormErrors>({});
  const { formRef, retry } = useErrorFocus();
  const update = (next: AssemblyForm, keys: (keyof AssemblyFormErrors)[]) => {
    setForm(next);
    if (keys.some((k) => errors[k]))
      setErrors((e) => ({ ...e, ...Object.fromEntries(keys.map((k) => [k, undefined])) }));
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const found = validateAssemblyForm(form);
    setErrors(found);
    if (Object.keys(found).length > 0) return retry();
    onSubmit(form);
  };
  const err = (k: keyof AssemblyFormErrors) => errors[k] && t(errors[k]!);
  return (
    <form ref={formRef} onSubmit={submit} noValidate className="flex flex-col gap-6">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Field id="input-asm-year" label={t('governance.asmForm.year')} required error={err('fiscalYear')}>
          {(c) => (
            <input
              {...c}
              type="text"
              inputMode="numeric"
              className={CONTROL_CLASS}
              value={form.fiscalYear}
              onChange={(e) =>
                update(changeAssemblyYear(form, e.target.value), ['fiscalYear', 'title', 'scheduledDate'])
              }
            />
          )}
        </Field>
        <div className="sm:col-span-2">
          <Field id="select-asm-type" label={t('governance.asmForm.type')}>
            {(c) => (
              <select
                {...c}
                className={CONTROL_CLASS}
                value={form.type}
                onChange={(e) => update({ ...form, type: e.target.value as AssemblyForm['type'] }, [])}
              >
                {ASSEMBLY_TYPES.map((id) => (
                  <option key={id} value={id}>
                    {t(`governance.types.${id}`)}
                  </option>
                ))}
              </select>
            )}
          </Field>
        </div>
      </div>
      <Field id="input-asm-title" label={t('governance.asmForm.subject')} required error={err('title')}>
        {(c) => (
          <input
            {...c}
            type="text"
            className={CONTROL_CLASS}
            value={form.title}
            onChange={(e) => update({ ...form, title: e.target.value }, ['title'])}
          />
        )}
      </Field>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Field id="input-asm-date" label={t('governance.asmForm.scheduled')} required error={err('scheduledDate')}>
          {(c) => (
            <input
              {...c}
              type="date"
              className={CONTROL_CLASS}
              value={form.scheduledDate}
              onChange={(e) => update({ ...form, scheduledDate: e.target.value }, ['scheduledDate'])}
            />
          )}
        </Field>
        <Field
          id="input-asm-deadline"
          label={t('governance.asmForm.deadline')}
          required
          error={err('approvalDeadline')}
        >
          {(c) => (
            <input
              {...c}
              type="date"
              className={CONTROL_CLASS}
              value={form.approvalDeadline}
              onChange={(e) => update({ ...form, approvalDeadline: e.target.value }, ['approvalDeadline'])}
            />
          )}
        </Field>
      </div>
      <Field id="textarea-asm-summary" label={t('governance.asmForm.summary')}>
        {(c) => (
          <textarea
            {...c}
            rows={4}
            className={CONTROL_CLASS}
            value={form.summary}
            onChange={(e) => update({ ...form, summary: e.target.value }, [])}
          />
        )}
      </Field>
      <Actions submitId="btn-asm-save" submitLabel={t('governance.asmForm.save')} onCancel={onCancel} />
    </form>
  );
}
