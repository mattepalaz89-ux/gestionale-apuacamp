// Ricevute ed email › Testi (pacchetto D-6, RCF-12): titoli, formula di attestazione, descrizione, dicitura
// fiscale, nota in fondo e cosa mostrare. Le modifiche restano nel modulo finché non si preme «Salva le modifiche».
import { useState, type JSX } from 'react';
import type { ReceiptTemplateConfig } from '../types';
import {
  DYNAMIC_PLACEHOLDER_TOKENS,
  RECEIPT_INTRO_DECLARATION_PRESETS,
  RECEIPT_SUBTEXT_PRESETS,
  RECEIPT_TAX_CLAUSE_PRESETS,
} from '../utils/formAndReceiptTemplates';
import { CONTROL_CLASS, Field } from '../ui/Field';
import { t, type MessageKey } from '../i18n';
import { insertToken } from './receiptSettingsPage';

type TextKey = 'introDeclarationText' | 'activityDescriptionSubtext' | 'legalTaxClause' | 'footerNotes';
type ShowKey =
  | 'showFiscalCodeAsd'
  | 'showAffiliation'
  | 'showMemberAddress'
  | 'showCardNumberAndInsurance'
  | 'showParentFiscalCode'
  | 'showParentContact'
  | 'showPaymentMethod'
  | 'showIbanOnReceipt'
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
  'showQuietanzaLine',
];

const TEXT_LABEL: Record<TextKey, MessageKey> = {
  introDeclarationText: 'settings.receipts.texts.intro',
  activityDescriptionSubtext: 'settings.receipts.texts.subtext',
  legalTaxClause: 'settings.receipts.texts.legal',
  footerNotes: 'settings.receipts.texts.footer',
};

const GROUP_CLASS = 'flex flex-col gap-3 rounded-card border border-border p-4';
const CHIP_CLASS =
  'inline-flex min-h-11 items-center rounded-control border border-border bg-surface-muted px-3 text-sm font-medium';
const CHECK_CLASS = 'flex min-h-11 items-center gap-3 text-sm font-medium';

export interface ReceiptTextsTabProps {
  config: ReceiptTemplateConfig;
  onChange(update: (c: ReceiptTemplateConfig) => ReceiptTemplateConfig): void;
}

export function ReceiptTextsTab({ config, onChange }: ReceiptTextsTabProps): JSX.Element {
  const [active, setActive] = useState<TextKey>('introDeclarationText');
  const set = <K extends keyof ReceiptTemplateConfig>(key: K, value: ReceiptTemplateConfig[K]) =>
    onChange((c) => ({ ...c, [key]: value }));

  const presets = (id: string, items: readonly { label: string; text: string }[], apply: (text: string) => void) => (
    <div className="flex flex-col gap-2">
      <span id={id} className="text-sm text-muted-foreground">
        {t('settings.receipts.texts.presets')}
      </span>
      <div role="group" aria-labelledby={id} className="flex flex-wrap gap-2">
        {items.map((p) => (
          <button key={p.label} type="button" className={CHIP_CLASS} onClick={() => apply(p.text)}>
            {p.label}
          </button>
        ))}
      </div>
    </div>
  );

  const textarea = (key: TextKey, id: string, rows: number) => (
    <Field id={id} label={t(TEXT_LABEL[key])}>
      {(c) => (
        <textarea
          {...c}
          rows={rows}
          className={CONTROL_CLASS}
          value={String(config[key] ?? '')}
          onFocus={() => setActive(key)}
          onChange={(e) => set(key, e.target.value)}
        />
      )}
    </Field>
  );

  const check = (id: string, label: string, checked: boolean, onToggle: (v: boolean) => void) => (
    <label key={id} className={CHECK_CLASS}>
      <input
        id={id}
        type="checkbox"
        className="size-4 shrink-0 accent-primary"
        checked={checked}
        onChange={(e) => onToggle(e.target.checked)}
      />
      <span>{label}</span>
    </label>
  );

  return (
    <div className="flex flex-col gap-4">
      <fieldset className={GROUP_CLASS}>
        <legend className="px-1 text-base font-semibold">{t('settings.receipts.texts.titles')}</legend>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {(
            [
              ['documentTitleReceipt', 'input-receipt-title-receipt', 'settings.receipts.texts.titleReceipt'],
              ['documentTitleQuote', 'input-receipt-title-quote', 'settings.receipts.texts.titleQuote'],
              ['documentTitleReminder', 'input-receipt-title-reminder', 'settings.receipts.texts.titleReminder'],
            ] as const
          ).map(([key, id, label]) => (
            <Field key={key} id={id} label={t(label)}>
              {(c) => (
                <input
                  {...c}
                  type="text"
                  autoComplete="off"
                  className={CONTROL_CLASS}
                  value={config[key]}
                  onChange={(e) => set(key, e.target.value)}
                />
              )}
            </Field>
          ))}
        </div>
      </fieldset>

      <div className={GROUP_CLASS} data-testid="receipt-variables">
        <h3 id="receipt-variables-title" className="text-base font-semibold">
          {t('settings.receipts.texts.variables')}
        </h3>
        <p className="text-sm text-muted-foreground" aria-live="polite">
          {t('settings.receipts.texts.variablesHint', { field: t(TEXT_LABEL[active]) })}
        </p>
        <div role="group" aria-labelledby="receipt-variables-title" className="flex flex-wrap gap-2">
          {DYNAMIC_PLACEHOLDER_TOKENS.map((tok) => (
            <button
              key={tok.token}
              type="button"
              className={`${CHIP_CLASS} font-mono`}
              aria-label={t('settings.receipts.texts.insert', { token: tok.token, label: tok.label })}
              onClick={() => onChange((c) => ({ ...c, [active]: insertToken(String(c[active] ?? ''), tok.token) }))}
            >
              {tok.token}
            </button>
          ))}
        </div>
      </div>

      <div className={GROUP_CLASS}>
        {check(
          'check-receipt-intro',
          t('settings.receipts.texts.introShow'),
          config.showIntroDeclaration !== false,
          (v) => set('showIntroDeclaration', v),
        )}
        {presets('receipt-intro-presets', RECEIPT_INTRO_DECLARATION_PRESETS, (text) =>
          onChange((c) => ({ ...c, introDeclarationText: text, showIntroDeclaration: true })),
        )}
        {textarea('introDeclarationText', 'input-receipt-intro', 3)}
      </div>

      <div className={GROUP_CLASS}>
        {presets('receipt-subtext-presets', RECEIPT_SUBTEXT_PRESETS, (text) => set('activityDescriptionSubtext', text))}
        {textarea('activityDescriptionSubtext', 'input-receipt-subtext', 2)}
      </div>

      <div className={GROUP_CLASS}>
        {check('check-receipt-legal', t('settings.receipts.texts.legalShow'), config.showLegalNotice, (v) =>
          set('showLegalNotice', v),
        )}
        {presets('receipt-legal-presets', RECEIPT_TAX_CLAUSE_PRESETS, (text) =>
          onChange((c) => ({ ...c, legalTaxClause: text, showLegalNotice: true })),
        )}
        {textarea('legalTaxClause', 'input-receipt-legal', 4)}
      </div>

      <div className={GROUP_CLASS}>{textarea('footerNotes', 'input-receipt-footer', 2)}</div>

      <fieldset className={GROUP_CLASS}>
        <legend className="px-1 text-base font-semibold">{t('settings.receipts.texts.visibility')}</legend>
        <div className="grid grid-cols-1 gap-x-4 sm:grid-cols-2 xl:grid-cols-3">
          {SHOW_KEYS.map((key) =>
            check(
              `check-receipt-${key}`,
              t(`settings.receipts.texts.show.${key}` as MessageKey),
              Boolean(config[key]),
              (v) => set(key, v),
            ),
          )}
        </div>
      </fieldset>
    </div>
  );
}
