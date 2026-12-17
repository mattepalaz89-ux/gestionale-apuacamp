// Finestra di emissione (pacchetto D-7, RCV-08): invio del PDF con Gmail. Si sceglie il modello, si
// controllano destinatario, oggetto e testo; «Salva nel modello» rende il testo quello dei prossimi invii.
import type { JSX } from 'react';
import { LogIn, Save, Send } from 'lucide-react';
import type { EmailTemplateId } from '../types';
import { Button } from '../ui/Button';
import { CONTROL_CLASS, Field } from '../ui/Field';
import { t } from '../i18n';

export const RECEIPT_EMAIL_TEMPLATES: readonly EmailTemplateId[] = [
  'ricevuta_evento',
  'ricevuta_tessera',
  'ricevuta_doposcuola',
  'ricevuta_gadget',
];

export interface ReceiptEmailSectionProps {
  connected: boolean;
  onConnect(): void;
  templateNames: Record<string, string>;
  templateId: EmailTemplateId;
  onTemplate(id: EmailTemplateId): void;
  recipient: string;
  onRecipient(v: string): void;
  subject: string;
  onSubject(v: string): void;
  body: string;
  onBody(v: string): void;
  attachmentName: string;
  error: string | null;
  sending: boolean;
  onSend(): void;
  /** Presente se il testo si può salvare nel modello. */
  onSaveTemplate?: () => void;
}

export function ReceiptEmailSection(props: ReceiptEmailSectionProps): JSX.Element {
  return (
    <div className="flex flex-col gap-4">
      {!props.connected && (
        <div className="flex flex-col gap-3 rounded-card border border-border bg-warning-soft p-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm">{t('receipts.issue.email.notConnected')}</p>
          <Button variant="secondary" icon={LogIn} onClick={props.onConnect}>
            {t('receipts.issue.email.connect')}
          </Button>
        </div>
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id="select-receipt-email-template" label={t('receipts.issue.email.template')}>
          {(c) => (
            <select
              {...c}
              className={CONTROL_CLASS}
              value={props.templateId}
              onChange={(e) => props.onTemplate(e.target.value as EmailTemplateId)}
            >
              {RECEIPT_EMAIL_TEMPLATES.map((id) => (
                <option key={id} value={id}>
                  {props.templateNames[id] ?? id}
                </option>
              ))}
            </select>
          )}
        </Field>
        <Field id="input-receipt-email-to" label={t('receipts.issue.email.to')} required>
          {(c) => (
            <input
              {...c}
              type="email"
              autoComplete="email"
              className={CONTROL_CLASS}
              value={props.recipient}
              onChange={(e) => props.onRecipient(e.target.value)}
            />
          )}
        </Field>
      </div>
      <Field id="input-receipt-email-subject" label={t('receipts.issue.email.subject')}>
        {(c) => (
          <input
            {...c}
            className={CONTROL_CLASS}
            value={props.subject}
            onChange={(e) => props.onSubject(e.target.value)}
          />
        )}
      </Field>
      <Field id="input-receipt-email-body" label={t('receipts.issue.email.body')}>
        {(c) => (
          <textarea
            {...c}
            rows={8}
            className={`${CONTROL_CLASS} py-2`}
            value={props.body}
            onChange={(e) => props.onBody(e.target.value)}
          />
        )}
      </Field>
      <p className="break-words text-sm text-muted-foreground">
        {t('receipts.issue.email.attachment', { name: props.attachmentName })}
      </p>
      {props.error && (
        <p role="alert" className="rounded-card bg-danger-soft p-3 text-sm text-danger">
          {props.error}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <Button
          id="btn-receipt-email-send"
          icon={Send}
          loading={props.sending}
          disabled={!props.connected}
          onClick={props.onSend}
        >
          {t(props.sending ? 'receipts.issue.email.sending' : 'receipts.issue.email.send')}
        </Button>
        {props.onSaveTemplate && (
          <Button variant="secondary" icon={Save} onClick={props.onSaveTemplate}>
            {t('receipts.issue.email.saveTemplate')}
          </Button>
        )}
      </div>
    </div>
  );
}
