// "Invia con Gmail" del modulo da firmare (redesign 2b-6b): email al genitore e modello per tutti i soci.
import { useRef, useState, type FormEvent, type JSX } from 'react';
import { Paperclip, Send, XCircle } from 'lucide-react';
import { Button } from '../ui/Button';
import { CONTROL_CLASS, Field } from '../ui/Field';
import { Icon } from '../ui/Icon';
import { FormGroup, useFocusFirstError } from '../events/formParts';
import { t } from '../i18n';
import type { AssociationProfile, Member } from '../types';
import { consentEmailDraft, validateConsentEmail, withConsentTemplate } from './consentForm';

const TEXTAREA = `${CONTROL_CLASS} py-2`;

export interface ConsentEmail {
  to: string;
  subject: string;
  body: string;
}

export interface ConsentEmailFormProps {
  member: Member;
  profile: AssociationProfile;
  docDate: string;
  attachmentName: string;
  /** Invia l'email; se non riesce rifiuta con l'errore da mostrare. */
  onSend(email: ConsentEmail): Promise<void>;
  onCancel(): void;
  /** Assente se il modello non si può salvare da qui. */
  onSaveTemplate?(subject: string, body: string): void;
}

export function ConsentEmailForm(p: ConsentEmailFormProps): JSX.Element {
  const [draft, setDraft] = useState(() => consentEmailDraft(p.member, p.profile, p.docDate));
  const [mode, setMode] = useState<'email' | 'template'>('email');
  const [tpl, setTpl] = useState({ subject: draft.subjectTemplate, body: draft.bodyTemplate });
  const [toError, setToError] = useState<string | undefined>();
  const [sendError, setSendError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const formRef = useRef<HTMLFormElement>(null);
  useFocusFirstError(formRef, attempt);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const err = validateConsentEmail(draft.to);
    if (err) {
      setToError(t(err));
      setAttempt((a) => a + 1);
      return;
    }
    setSending(true);
    setSendError(null);
    try {
      await p.onSend({ to: draft.to.trim(), subject: draft.subject.trim(), body: draft.body });
    } catch (error) {
      const reason = error instanceof Error && error.message ? error.message : '';
      setSendError(
        reason ? t('members.consent.errors.sendFailed', { reason }) : t('members.consent.errors.sendFailedGeneric'),
      );
    } finally {
      setSending(false);
    }
  };

  const saveTemplate = (e: FormEvent) => {
    e.preventDefault();
    p.onSaveTemplate?.(tpl.subject, tpl.body);
    const next = consentEmailDraft(p.member, withConsentTemplate(p.profile, tpl.subject, tpl.body), p.docDate);
    setDraft((cur) => ({ ...next, to: cur.to }));
    setMode('email');
  };

  if (mode === 'template') {
    return (
      <form onSubmit={saveTemplate} className="flex flex-col gap-4" aria-label={t('members.consent.template.title')}>
        <FormGroup title={t('members.consent.template.title')}>
          <Field label={t('members.consent.template.subject')}>
            {(c) => (
              <input
                {...c}
                type="text"
                className={CONTROL_CLASS}
                value={tpl.subject}
                onChange={(e) => setTpl((cur) => ({ ...cur, subject: e.target.value }))}
              />
            )}
          </Field>
          <Field label={t('members.consent.template.body')} hint={t('members.consent.template.variables')}>
            {(c) => (
              <textarea
                {...c}
                rows={8}
                className={TEXTAREA}
                value={tpl.body}
                onChange={(e) => setTpl((cur) => ({ ...cur, body: e.target.value }))}
              />
            )}
          </Field>
        </FormGroup>
        <div className="flex flex-wrap gap-2">
          <Button type="submit">{t('members.consent.template.save')}</Button>
          <Button type="button" variant="ghost" onClick={() => setMode('email')}>
            {t('members.consent.template.cancel')}
          </Button>
        </div>
      </form>
    );
  }

  return (
    <form
      ref={formRef}
      onSubmit={submit}
      noValidate
      className="flex flex-col gap-4"
      aria-label={t('members.consent.email.title')}
    >
      <FormGroup title={t('members.consent.email.title')}>
        <Field label={t('members.consent.email.to')} required error={toError}>
          {(c) => (
            <input
              {...c}
              type="email"
              autoComplete="email"
              className={CONTROL_CLASS}
              value={draft.to}
              onChange={(e) => {
                setDraft((cur) => ({ ...cur, to: e.target.value }));
                if (toError) setToError(undefined);
              }}
            />
          )}
        </Field>
        <Field label={t('members.consent.email.subject')}>
          {(c) => (
            <input
              {...c}
              type="text"
              className={CONTROL_CLASS}
              value={draft.subject}
              onChange={(e) => setDraft((cur) => ({ ...cur, subject: e.target.value }))}
            />
          )}
        </Field>
        <Field label={t('members.consent.email.body')}>
          {(c) => (
            <textarea
              {...c}
              rows={8}
              className={TEXTAREA}
              value={draft.body}
              onChange={(e) => setDraft((cur) => ({ ...cur, body: e.target.value }))}
            />
          )}
        </Field>
        <p className="flex min-w-0 items-center gap-2 text-sm text-muted-foreground">
          <Icon icon={Paperclip} />
          <span className="min-w-0 break-all">{t('members.consent.email.attachment', { file: p.attachmentName })}</span>
        </p>
      </FormGroup>

      {sendError && (
        <p role="alert" className="flex items-start gap-2 rounded-card bg-danger-soft px-4 py-3 text-foreground">
          <span className="mt-1 text-danger">
            <Icon icon={XCircle} tone="danger" />
          </span>
          <span>{sendError}</span>
        </p>
      )}

      <div className="flex flex-wrap gap-2">
        <Button type="submit" icon={Send} loading={sending} disabled={sending}>
          {sending ? t('members.consent.email.sending') : t('members.consent.email.send')}
        </Button>
        <Button type="button" variant="ghost" onClick={p.onCancel}>
          {t('members.consent.email.cancel')}
        </Button>
      </div>
      {p.onSaveTemplate && (
        <Button type="button" variant="ghost" className="self-start" onClick={() => setMode('template')}>
          {t('members.consent.email.editTemplate')}
        </Button>
      )}
    </form>
  );
}
