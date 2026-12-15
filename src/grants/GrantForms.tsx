// Pannelli dei Bandi (redesign 2b-11): scheda del bando con documenti (BAN-04, BAN-05, BAN-06) e modulo
// nuovo / modifica (BAN-02).
import { useRef, useState, type ChangeEvent, type FormEvent, type JSX } from 'react';
import { ExternalLink, FileText, HardDrive, Pencil, Plus, Trash2, Upload, X } from 'lucide-react';
import type { GrantDocument, GrantItem } from '../types';
import { Button } from '../ui/Button';
import { CONTROL_CLASS, Field } from '../ui/Field';
import { Icon } from '../ui/Icon';
import { StatusBadge } from '../ui/StatusBadge';
import { formatCurrency, t } from '../i18n';
import { useFocusFirstError } from '../events/formParts';
import { formatIsoToDisplay } from '../utils/dates';
import { deadlineLabel, GRANT_TONE } from './GrantsList';
import {
  deadlineInfo,
  GRANT_DOC_CATEGORIES,
  GRANT_STATUSES,
  validateGrantForm,
  type GrantDocForm,
  type GrantForm,
  type GrantFormErrors,
} from './grantsPage';

const LINK_CLASS =
  'inline-flex min-h-11 items-center gap-2 rounded-control border border-border px-3 text-sm font-medium';

function useErrorFocus() {
  const formRef = useRef<HTMLFormElement>(null);
  const [attempt, setAttempt] = useState(0);
  useFocusFirstError(formRef, attempt);
  return { formRef, retry: () => setAttempt((n) => n + 1) };
}

export function GrantFormPanel({
  initial,
  onSubmit,
  onCancel,
}: {
  initial: GrantForm;
  onSubmit(form: GrantForm): void;
  onCancel(): void;
}): JSX.Element {
  const [form, setForm] = useState(initial);
  const [errors, setErrors] = useState<GrantFormErrors>({});
  const { formRef, retry } = useErrorFocus();
  const set = <K extends keyof GrantForm>(key: K, value: GrantForm[K]) => {
    setForm((f) => ({ ...f, [key]: value }));
    if (key in errors) setErrors((e) => ({ ...e, [key]: undefined }));
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const found = validateGrantForm(form);
    setErrors(found);
    if (Object.keys(found).length > 0) return retry();
    onSubmit(form);
  };
  const err = (k: keyof GrantForm) => {
    const key = errors[k as keyof GrantFormErrors];
    return key && t(key);
  };
  const input = (
    key: Exclude<keyof GrantForm, 'status'>,
    id: string,
    label: string,
    opts: { type?: string; required?: boolean; hint?: string; decimal?: boolean } = {},
  ) => (
    <Field id={id} label={label} hint={opts.hint} required={opts.required} error={err(key)}>
      {(c) => (
        <input
          {...c}
          type={opts.type ?? 'text'}
          inputMode={opts.decimal ? 'decimal' : undefined}
          className={CONTROL_CLASS}
          value={form[key]}
          onChange={(e) => set(key, e.target.value)}
        />
      )}
    </Field>
  );
  const area = (key: 'keyCharacteristics' | 'usefulContacts' | 'notes', id: string, label: string) => (
    <Field id={id} label={label}>
      {(c) => (
        <textarea
          {...c}
          rows={3}
          className={CONTROL_CLASS}
          value={form[key]}
          onChange={(e) => set(key, e.target.value)}
        />
      )}
    </Field>
  );
  return (
    <form ref={formRef} onSubmit={submit} noValidate className="flex flex-col gap-6">
      {input('title', 'input-grant-title', t('grants.form.title'), { required: true })}
      {input('promoter', 'input-grant-promoter', t('grants.form.promoter'), { hint: t('grants.form.promoterHint') })}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        {input('submissionDeadline', 'input-grant-submission', t('grants.form.submission'), { type: 'date' })}
        {input('reportingDeadline', 'input-grant-reporting', t('grants.form.reporting'), { type: 'date' })}
      </div>
      <Field id="select-grant-status" label={t('grants.form.status')}>
        {(c) => (
          <select
            {...c}
            className={CONTROL_CLASS}
            value={form.status}
            onChange={(e) => set('status', e.target.value as GrantForm['status'])}
          >
            {GRANT_STATUSES.map((s) => (
              <option key={s} value={s}>
                {t(`grants.statuses.${s}`)}
              </option>
            ))}
          </select>
        )}
      </Field>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        {input('requestedAmount', 'input-grant-requested', t('grants.form.requested'), { decimal: true })}
        {input('approvedAmount', 'input-grant-approved', t('grants.form.approved'), { decimal: true })}
      </div>
      {input('portalUrl', 'input-grant-portal', t('grants.form.portal'), { type: 'url' })}
      {area('keyCharacteristics', 'textarea-grant-characteristics', t('grants.form.characteristics'))}
      {area('usefulContacts', 'textarea-grant-contacts', t('grants.form.contacts'))}
      {area('notes', 'textarea-grant-notes', t('grants.form.notes'))}
      <div className="flex flex-wrap justify-end gap-2">
        <Button variant="secondary" onClick={onCancel}>
          {t('common.actions.close')}
        </Button>
        <Button id="btn-grant-save" type="submit">
          {t('grants.form.save')}
        </Button>
      </div>
    </form>
  );
}

function Info({ label, children }: { label: string; children: string }) {
  return (
    <div className="flex flex-col">
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd className="font-medium tabular-nums break-words">{children}</dd>
    </div>
  );
}

function TextBlock({ title, text }: { title: string; text?: string }) {
  if (!text) return null;
  return (
    <div className="flex flex-col gap-1">
      <h3 className="font-semibold">{title}</h3>
      <p className="whitespace-pre-line text-sm break-words">{text}</p>
    </div>
  );
}

/** Avviso dentro la scheda: il pannello è una finestra modale, quindi i pulsanti dei messaggi in basso non si raggiungono. */
export type GrantNotice = { kind: 'removed'; name: string } | { kind: 'summary'; url?: string };

export interface GrantDetailHandlers {
  onEdit(): void;
  onSaveSummary(): void;
  onDelete(): void;
  onAddDocument(form: GrantDocForm): void;
  onUploadDocument(file: File, form: GrantDocForm): void;
  onRemoveDocument(doc: GrantDocument): void;
  onUndoRemove(): void;
}

export function GrantDetail({
  grant,
  now,
  busy,
  folder,
  notice,
  h,
}: {
  grant: GrantItem;
  now: Date;
  busy: boolean;
  folder: string;
  notice: GrantNotice | null;
  h: GrantDetailHandlers;
}): JSX.Element {
  const d = deadlineInfo(grant, now);
  const [doc, setDoc] = useState<GrantDocForm>({ name: '', category: 'bando_avviso', notes: '' });
  const [nameError, setNameError] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const docs = grant.documents || [];
  const none = t('grants.detail.none');

  const addDoc = (e: FormEvent) => {
    e.preventDefault();
    if (!doc.name.trim()) {
      setNameError(true);
      document.getElementById('input-grant-doc-name')?.focus();
      return;
    }
    h.onAddDocument(doc);
    setDoc((f) => ({ ...f, name: '', notes: '' }));
  };
  const onFile = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    h.onUploadDocument(file, doc);
    setDoc((f) => ({ ...f, notes: '' }));
  };

  return (
    <div className="flex flex-col gap-6" data-testid="grant-detail">
      <div className="flex flex-wrap items-center gap-2">
        <StatusBadge tone={GRANT_TONE[grant.status]}>{t(`grants.statuses.${grant.status}`)}</StatusBadge>
      </div>
      <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Info label={t('grants.detail.promoter')}>{grant.promoter || none}</Info>
        <Info label={t('grants.detail.submission')}>
          {grant.submissionDeadline ? deadlineLabel('submission', grant.submissionDeadline, d.submission) : none}
        </Info>
        <Info label={t('grants.detail.reporting')}>
          {grant.reportingDeadline ? deadlineLabel('reporting', grant.reportingDeadline, d.reporting) : none}
        </Info>
        <Info label={t('grants.detail.requested')}>{formatCurrency(grant.requestedAmount || 0)}</Info>
        <Info label={t('grants.detail.approved')}>{formatCurrency(grant.approvedAmount || 0)}</Info>
      </dl>
      <div className="flex flex-wrap gap-2">
        <Button id="btn-grant-edit" variant="secondary" icon={Pencil} onClick={h.onEdit}>
          {t('grants.detail.edit')}
        </Button>
        <Button id="btn-grant-summary" variant="secondary" icon={HardDrive} disabled={busy} onClick={h.onSaveSummary}>
          {t('grants.detail.saveSummary')}
        </Button>
        {grant.portalUrl && (
          <a href={grant.portalUrl} target="_blank" rel="noreferrer" className={LINK_CLASS}>
            <Icon icon={ExternalLink} />
            {t('grants.detail.portal')}
          </a>
        )}
      </div>
      {notice?.kind === 'summary' && (
        <div
          role="status"
          data-testid="grant-notice"
          className="flex flex-wrap items-center gap-3 rounded-card bg-surface-muted p-3 text-sm"
        >
          <span className="min-w-0 flex-1">{t('grants.detail.summarySaved')}</span>
          {notice.url && (
            <a href={notice.url} target="_blank" rel="noreferrer" className={LINK_CLASS}>
              <Icon icon={ExternalLink} />
              {t('grants.detail.summaryOpen')}
            </a>
          )}
        </div>
      )}
      <TextBlock title={t('grants.detail.characteristics')} text={grant.keyCharacteristics} />
      <TextBlock title={t('grants.detail.contacts')} text={grant.usefulContacts} />
      <TextBlock title={t('grants.detail.notes')} text={grant.notes} />

      <section aria-labelledby="grant-docs-title" className="flex flex-col gap-4 border-t border-border pt-4">
        <h3 id="grant-docs-title" className="text-lg font-semibold">
          {t('grants.docs.title', { count: docs.length })}
        </h3>
        {notice?.kind === 'removed' && (
          <div
            role="status"
            data-testid="grant-notice"
            className="flex flex-wrap items-center gap-3 rounded-card bg-surface-muted p-3 text-sm"
          >
            <span className="min-w-0 flex-1 break-words">{t('grants.docs.removed', { name: notice.name })}</span>
            <Button id="btn-grant-doc-undo" variant="secondary" onClick={h.onUndoRemove}>
              {t('common.actions.undo')}
            </Button>
          </div>
        )}
        {docs.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t('grants.docs.empty')}</p>
        ) : (
          <ul className="flex flex-col divide-y divide-border">
            {docs.map((x) => (
              <li key={x.id} data-testid={`grant-doc-${x.id}`} className="flex flex-wrap items-start gap-3 py-3">
                <Icon icon={FileText} />
                <div className="flex min-w-0 flex-1 flex-col">
                  <span className="font-medium break-words">{x.name}</span>
                  <span className="text-sm text-muted-foreground break-words">
                    {[t(`grants.docCategories.${x.category}`), formatIsoToDisplay(x.uploadedAt), x.notes]
                      .filter(Boolean)
                      .join(' · ')}
                  </span>
                </div>
                <div className="flex flex-wrap gap-2">
                  {x.driveFileUrl && (
                    <a
                      href={x.driveFileUrl}
                      target="_blank"
                      rel="noreferrer"
                      aria-label={t('grants.docs.openLabel', { name: x.name })}
                      className={LINK_CLASS}
                    >
                      <Icon icon={ExternalLink} />
                      {t('grants.docs.open')}
                    </a>
                  )}
                  <Button
                    variant="ghost"
                    icon={X}
                    aria-label={t('grants.docs.removeLabel', { name: x.name })}
                    onClick={() => h.onRemoveDocument(x)}
                  >
                    {t('grants.docs.remove')}
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}
        <form onSubmit={addDoc} noValidate className="flex flex-col gap-4 rounded-card bg-surface-muted p-4">
          <Field
            id="input-grant-doc-name"
            label={t('grants.docs.name')}
            error={nameError ? t('grants.docs.nameError') : undefined}
          >
            {(c) => (
              <input
                {...c}
                type="text"
                className={CONTROL_CLASS}
                value={doc.name}
                onChange={(e) => {
                  setDoc((f) => ({ ...f, name: e.target.value }));
                  setNameError(false);
                }}
              />
            )}
          </Field>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field id="select-grant-doc-category" label={t('grants.docs.category')}>
              {(c) => (
                <select
                  {...c}
                  className={CONTROL_CLASS}
                  value={doc.category}
                  onChange={(e) => setDoc((f) => ({ ...f, category: e.target.value as GrantDocument['category'] }))}
                >
                  {GRANT_DOC_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {t(`grants.docCategories.${cat}`)}
                    </option>
                  ))}
                </select>
              )}
            </Field>
            <Field id="input-grant-doc-notes" label={t('grants.docs.notes')}>
              {(c) => (
                <input
                  {...c}
                  type="text"
                  className={CONTROL_CLASS}
                  value={doc.notes}
                  onChange={(e) => setDoc((f) => ({ ...f, notes: e.target.value }))}
                />
              )}
            </Field>
          </div>
          <p className="text-sm text-muted-foreground">{t('grants.docs.uploadHint', { folder })}</p>
          <div className="flex flex-wrap gap-2">
            <Button id="btn-grant-doc-add" type="submit" variant="secondary" icon={Plus}>
              {t('grants.docs.add')}
            </Button>
            <Button
              id="btn-grant-doc-upload"
              variant="secondary"
              icon={Upload}
              disabled={busy}
              onClick={() => fileRef.current?.click()}
            >
              {t('grants.docs.upload')}
            </Button>
            <input
              ref={fileRef}
              type="file"
              className="hidden"
              aria-hidden="true"
              tabIndex={-1}
              data-testid="grant-file-input"
              onChange={onFile}
            />
          </div>
        </form>
      </section>

      <div className="border-t border-border pt-4">
        <Button id="btn-grant-delete" variant="danger" icon={Trash2} onClick={h.onDelete}>
          {t('grants.detail.delete')}
        </Button>
      </div>
    </div>
  );
}
