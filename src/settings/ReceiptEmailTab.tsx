// Ricevute ed email › Email (pacchetto D-6, RCF-14): i modelli dei messaggi che partono con il PDF.
// Le modifiche restano nel modulo fino a «Salva le modifiche», insieme a testi e campi.
import { useState, type JSX } from 'react';
import type { EmailTemplateConfig, EmailTemplateId } from '../types';
import { DYNAMIC_PLACEHOLDER_TOKENS } from '../utils/formAndReceiptTemplates';
import { CONTROL_CLASS, Field } from '../ui/Field';
import { t } from '../i18n';
import { insertToken, type EmailTemplates } from './receiptSettingsPage';

const CHIP_CLASS =
  'inline-flex min-h-11 items-center rounded-control border border-border bg-surface-muted px-3 font-mono text-sm';

export interface ReceiptEmailTabProps {
  emails: EmailTemplates;
  onChange(update: (e: EmailTemplates) => EmailTemplates): void;
}

export function ReceiptEmailTab({ emails, onChange }: ReceiptEmailTabProps): JSX.Element {
  const [selected, setSelected] = useState<EmailTemplateId>('ricevuta_evento');
  const current = emails[selected];
  const patch = (p: Partial<EmailTemplateConfig>) =>
    onChange((all) => ({ ...all, [selected]: { ...all[selected], ...p } }));

  return (
    <div className="flex flex-col gap-4" data-testid="receipt-email">
      <p className="text-sm text-muted-foreground">{t('settings.receipts.email.hint')}</p>
      <Field id="select-email-template" label={t('settings.receipts.email.pick')} hint={current.description}>
        {(c) => (
          <select
            {...c}
            className={CONTROL_CLASS}
            value={selected}
            onChange={(e) => setSelected(e.target.value as EmailTemplateId)}
          >
            {(Object.values(emails) as EmailTemplateConfig[]).map((tpl) => (
              <option key={tpl.id} value={tpl.id}>
                {tpl.name}
              </option>
            ))}
          </select>
        )}
      </Field>
      <Field id="input-email-subject" label={t('settings.receipts.email.subject')}>
        {(c) => (
          <input
            {...c}
            type="text"
            autoComplete="off"
            className={CONTROL_CLASS}
            value={current.subjectTemplate}
            onChange={(e) => patch({ subjectTemplate: e.target.value })}
          />
        )}
      </Field>
      <Field id="input-email-body" label={t('settings.receipts.email.body')}>
        {(c) => (
          <textarea
            {...c}
            rows={8}
            className={CONTROL_CLASS}
            value={current.bodyTemplate}
            onChange={(e) => patch({ bodyTemplate: e.target.value })}
          />
        )}
      </Field>
      <div className="flex flex-col gap-2">
        <span id="email-variables-title" className="text-sm font-medium">
          {t('settings.receipts.email.variables')}
        </span>
        <div role="group" aria-labelledby="email-variables-title" className="flex flex-wrap gap-2">
          {DYNAMIC_PLACEHOLDER_TOKENS.map((tok) => (
            <button
              key={tok.token}
              type="button"
              className={CHIP_CLASS}
              aria-label={t('settings.receipts.texts.insert', { token: tok.token, label: tok.label })}
              onClick={() => patch({ bodyTemplate: insertToken(current.bodyTemplate, tok.token) })}
            >
              {tok.token}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
