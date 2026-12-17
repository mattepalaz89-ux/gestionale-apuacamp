// Finestra di emissione (pacchetto D-7, RCV-09, RCV-11, RCV-12): personalizzazione della singola ricevuta.
// Campi, testi e righe valgono solo per questo documento finché non si preme «Salva come modello
// dell'associazione»; il modello del documento si cambia subito per tutti, con «Annulla».
import { useId, useState, type JSX } from 'react';
import { Check, Plus, Save, Stamp, Trash2 } from 'lucide-react';
import type { ReceiptLayoutTemplateId, ReceiptTemplateConfig } from '../types';
import {
  RECEIPT_CUSTOM_LINE_SUGGESTIONS,
  RECEIPT_LAYOUT_TEMPLATES,
  RECEIPT_SUBTEXT_PRESETS,
  RECEIPT_TAX_CLAUSE_PRESETS,
} from '../utils/formAndReceiptTemplates';
import { newId } from '../utils/ids';
import { Button, IconButton } from '../ui/Button';
import { CONTROL_CLASS, Field } from '../ui/Field';
import { Icon } from '../ui/Icon';
import { t, type MessageKey } from '../i18n';

type ShowKey =
  | 'showFiscalCodeAsd'
  | 'showAffiliation'
  | 'showMemberAddress'
  | 'showCardNumberAndInsurance'
  | 'showParentFiscalCode'
  | 'showParentContact'
  | 'showPaymentMethod'
  | 'showIbanOnReceipt'
  | 'showLegalNotice'
  | 'showStamp'
  | 'showSignature'
  | 'showQuietanzaLine';

const SHOW_KEYS: readonly ShowKey[] = [
  'showFiscalCodeAsd',
  'showAffiliation',
  'showMemberAddress',
  'showCardNumberAndInsurance',
  'showParentFiscalCode',
  'showParentContact',
  'showPaymentMethod',
  'showIbanOnReceipt',
  'showLegalNotice',
  'showStamp',
  'showSignature',
  'showQuietanzaLine',
];

const GROUP_CLASS = 'flex flex-col gap-3 rounded-card border border-border p-4';
const CHIP_CLASS =
  'inline-flex min-h-11 items-center rounded-control border border-border bg-surface-muted px-3 text-sm font-medium';
const CHECK_CLASS = 'flex min-h-11 items-center gap-3 text-sm font-medium';

export interface ReceiptCustomizeSectionProps {
  config: ReceiptTemplateConfig;
  onChange(update: (c: ReceiptTemplateConfig) => ReceiptTemplateConfig): void;
  onLayout(id: ReceiptLayoutTemplateId): void;
  /** Presente se c'è qualcosa da salvare come modello dell'associazione. */
  onSaveAsDefault?: () => void;
  hasStamp: boolean;
  hasSignature: boolean;
  onOpenStampSettings(): void;
}

export function ReceiptCustomizeSection(props: ReceiptCustomizeSectionProps): JSX.Element {
  const id = useId();
  const { config, onChange } = props;
  const [lineLabel, setLineLabel] = useState('');
  const [lineValue, setLineValue] = useState('');
  const layout = config.layoutTemplate || 'standard';
  const set = <K extends keyof ReceiptTemplateConfig>(key: K, value: ReceiptTemplateConfig[K]) =>
    onChange((c) => ({ ...c, [key]: value }));
  const addLine = (label: string, value: string) =>
    onChange((c) => ({ ...c, customLines: [...c.customLines, { id: newId('rl'), label, value }] }));

  const presets = (labelId: string, items: readonly { label: string; text: string }[], apply: (s: string) => void) => (
    <div role="group" aria-labelledby={labelId} className="flex flex-wrap gap-2">
      {items.map((p) => (
        <button key={p.label} type="button" className={CHIP_CLASS} onClick={() => apply(p.text)}>
          {p.label}
        </button>
      ))}
    </div>
  );

  return (
    <div className="flex flex-col gap-4">
      <fieldset className={GROUP_CLASS}>
        <legend className="px-1 text-base font-semibold">{t('receipts.issue.customize.layout')}</legend>
        <div className="flex flex-wrap gap-2">
          {RECEIPT_LAYOUT_TEMPLATES.map((tpl) => (
            <button
              key={tpl.id}
              id={`btn-receipt-issue-layout-${tpl.id}`}
              type="button"
              aria-pressed={layout === tpl.id}
              onClick={() => layout !== tpl.id && props.onLayout(tpl.id)}
              className={`inline-flex min-h-11 items-center gap-2 rounded-control border px-3 text-sm font-medium ${
                layout === tpl.id ? 'border-primary bg-primary-soft' : 'border-border'
              }`}
            >
              {layout === tpl.id && <Icon icon={Check} />}
              {tpl.name}
            </button>
          ))}
        </div>
        <p className="text-sm text-muted-foreground">{t('receipts.issue.customize.layoutHint')}</p>
      </fieldset>

      <fieldset className={GROUP_CLASS}>
        <legend className="px-1 text-base font-semibold">{t('receipts.issue.customize.visibility')}</legend>
        <div className="grid gap-1 sm:grid-cols-2">
          {SHOW_KEYS.map((key) => (
            <label key={key} className={CHECK_CLASS}>
              <input
                type="checkbox"
                className="size-5 accent-primary"
                checked={Boolean(config[key])}
                onChange={(e) => set(key, e.target.checked)}
              />
              {t(`receipts.issue.customize.show.${key}` as MessageKey)}
            </label>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-3 text-sm text-muted-foreground">
          <span>
            {t(props.hasStamp ? 'receipts.issue.customize.stampReady' : 'receipts.issue.customize.stampMissing')}{' '}
            {t(
              props.hasSignature
                ? 'receipts.issue.customize.signatureReady'
                : 'receipts.issue.customize.signatureMissing',
            )}
          </span>
          <Button variant="ghost" icon={Stamp} onClick={props.onOpenStampSettings}>
            {t('receipts.issue.customize.stampSettings')}
          </Button>
        </div>
      </fieldset>

      <div className={GROUP_CLASS}>
        <Field id={`${id}-subtext`} label={t('receipts.issue.customize.subtext')}>
          {(c) => (
            <textarea
              {...c}
              rows={2}
              className={`${CONTROL_CLASS} py-2`}
              value={config.activityDescriptionSubtext}
              onChange={(e) => set('activityDescriptionSubtext', e.target.value)}
            />
          )}
        </Field>
        <span id={`${id}-subtext-presets`} className="text-sm text-muted-foreground">
          {t('receipts.issue.customize.presets')}
        </span>
        {presets(`${id}-subtext-presets`, RECEIPT_SUBTEXT_PRESETS, (s) => set('activityDescriptionSubtext', s))}
      </div>

      <div className={GROUP_CLASS}>
        <Field id={`${id}-legal`} label={t('receipts.issue.customize.legal')}>
          {(c) => (
            <textarea
              {...c}
              rows={3}
              className={`${CONTROL_CLASS} py-2`}
              value={config.legalTaxClause}
              onChange={(e) => set('legalTaxClause', e.target.value)}
            />
          )}
        </Field>
        <span id={`${id}-legal-presets`} className="text-sm text-muted-foreground">
          {t('receipts.issue.customize.presets')}
        </span>
        {presets(`${id}-legal-presets`, RECEIPT_TAX_CLAUSE_PRESETS, (s) => set('legalTaxClause', s))}
      </div>

      <section aria-labelledby={`${id}-lines`} className={GROUP_CLASS}>
        <h4 id={`${id}-lines`} className="text-base font-semibold">
          {t('receipts.issue.customize.lines')}
        </h4>
        <div role="group" aria-label={t('receipts.issue.customize.suggested')} className="flex flex-wrap gap-2">
          {RECEIPT_CUSTOM_LINE_SUGGESTIONS.map((s) => (
            <button key={s.label} type="button" className={CHIP_CLASS} onClick={() => addLine(s.label, s.value)}>
              <Icon icon={Plus} />
              <span className="ml-1">{s.label}</span>
            </button>
          ))}
        </div>
        {config.customLines.length > 0 && (
          <ul className="flex flex-col gap-3">
            {config.customLines.map((line, index) => (
              <li key={line.id} className="flex flex-col gap-2 sm:flex-row sm:items-end">
                <div className="min-w-0 sm:w-1/3">
                  <Field label={t('receipts.issue.customize.lineLabel', { n: index + 1 })}>
                    {(c) => (
                      <input
                        {...c}
                        className={CONTROL_CLASS}
                        value={line.label}
                        onChange={(e) =>
                          onChange((cfg) => ({
                            ...cfg,
                            customLines: cfg.customLines.map((l) =>
                              l.id === line.id ? { ...l, label: e.target.value } : l,
                            ),
                          }))
                        }
                      />
                    )}
                  </Field>
                </div>
                <div className="min-w-0 flex-1">
                  <Field label={t('receipts.issue.customize.lineValue', { n: index + 1 })}>
                    {(c) => (
                      <input
                        {...c}
                        className={CONTROL_CLASS}
                        value={line.value}
                        onChange={(e) =>
                          onChange((cfg) => ({
                            ...cfg,
                            customLines: cfg.customLines.map((l) =>
                              l.id === line.id ? { ...l, value: e.target.value } : l,
                            ),
                          }))
                        }
                      />
                    )}
                  </Field>
                </div>
                <IconButton
                  icon={Trash2}
                  label={t('receipts.issue.customize.lineRemove', { label: line.label || String(index + 1) })}
                  onClick={() =>
                    onChange((cfg) => ({ ...cfg, customLines: cfg.customLines.filter((l) => l.id !== line.id) }))
                  }
                />
              </li>
            ))}
          </ul>
        )}
        <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
          <div className="min-w-0 sm:w-1/3">
            <Field id={`${id}-new-label`} label={t('receipts.issue.customize.newLabel')}>
              {(c) => (
                <input
                  {...c}
                  className={CONTROL_CLASS}
                  value={lineLabel}
                  onChange={(e) => setLineLabel(e.target.value)}
                />
              )}
            </Field>
          </div>
          <div className="min-w-0 flex-1">
            <Field id={`${id}-new-value`} label={t('receipts.issue.customize.newValue')}>
              {(c) => (
                <input
                  {...c}
                  className={CONTROL_CLASS}
                  value={lineValue}
                  onChange={(e) => setLineValue(e.target.value)}
                />
              )}
            </Field>
          </div>
          <Button
            variant="secondary"
            icon={Plus}
            disabled={!lineLabel.trim() || !lineValue.trim()}
            onClick={() => {
              addLine(lineLabel.trim(), lineValue.trim());
              setLineLabel('');
              setLineValue('');
            }}
          >
            {t('receipts.issue.customize.addLine')}
          </Button>
        </div>
        <p className="text-sm text-muted-foreground">{t('receipts.issue.customize.newValueHint')}</p>
      </section>

      {props.onSaveAsDefault && (
        <div className="flex flex-col gap-2 rounded-card border border-border bg-surface-muted p-4">
          <p className="text-sm">{t('receipts.issue.customize.saveHint')}</p>
          <div>
            <Button id="btn-receipt-save-as-default" variant="secondary" icon={Save} onClick={props.onSaveAsDefault}>
              {t('receipts.issue.customize.saveAsDefault')}
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
