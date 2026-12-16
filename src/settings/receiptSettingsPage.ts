// Regole di Impostazioni › Ricevute ed email (pacchetto D-6, RCF-08…RCF-17, IMP-18).
// Testi, campi, posizione di timbro e firma e modelli email si salvano con «Salva modifiche»: si salva solo ciò
// che è cambiato, partendo dal profilo più recente (un'altra persona sullo stesso account non perde il suo lavoro).
import type { MessageKey } from '../i18n';
import type { AppIntent } from '../navigation/sections';
import type {
  AssociationProfile,
  EmailTemplateConfig,
  EmailTemplateId,
  Member,
  ReceiptDynamicField,
  ReceiptDynamicFieldPosition,
  ReceiptDynamicFieldType,
  ReceiptTemplateConfig,
} from '../types';
import {
  DEFAULT_DYNAMIC_FIELDS,
  DEFAULT_EMAIL_TEMPLATES,
  DEFAULT_RECEIPT_CONFIG,
  DEFAULT_SIGNATURE_OVERLAY,
  DEFAULT_STAMP_OVERLAY,
  resolveDynamicTextPlaceholders,
  resolveEmailTemplates,
  resolveReceiptConfig,
  type ReceiptPlaceholderContext,
} from '../utils/formAndReceiptTemplates';

export type EmailTemplates = Record<EmailTemplateId, EmailTemplateConfig>;
export type PreviewDocType = 'ricevuta' | 'preventivo' | 'sollecito';
export type ReceiptTab = 'texts' | 'fields' | 'stamp' | 'email' | 'discounts';

const TAB_BY_INTENT: Partial<Record<AppIntent, ReceiptTab>> = {
  'open-receipt-texts': 'texts',
  'open-receipt-stamp': 'stamp',
  'open-receipt-email': 'email',
  'open-receipt-discounts': 'discounts',
};

/** Una richiesta dalla ricerca o dalla guida («Timbro e firma», «Diciture sconto»…) → la scheda da aprire. */
export function receiptTabForIntent(intent: AppIntent, seq: number): { tab: ReceiptTab; seq: number } | null {
  const tab = TAB_BY_INTENT[intent];
  return tab ? { tab, seq } : null;
}

export interface ReceiptSettingsForm {
  config: ReceiptTemplateConfig;
  emails: EmailTemplates;
}

export interface ReceiptSettingsChanges {
  config: Partial<ReceiptTemplateConfig>;
  emails: Partial<EmailTemplates>;
}

export function receiptSettingsFormFor(profile: AssociationProfile): ReceiptSettingsForm {
  return { config: resolveReceiptConfig(profile), emails: resolveEmailTemplates(profile) };
}

const same = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b);

const configKeys = (a: ReceiptTemplateConfig, b: ReceiptTemplateConfig) =>
  Array.from(new Set([...Object.keys(a), ...Object.keys(b)])) as (keyof ReceiptTemplateConfig)[];

/** Le voci che chi compila ha davvero cambiato rispetto a quando ha aperto la pagina. */
export function receiptSettingsChanges(base: ReceiptSettingsForm, form: ReceiptSettingsForm): ReceiptSettingsChanges {
  const config: Partial<ReceiptTemplateConfig> = {};
  for (const key of configKeys(base.config, form.config)) {
    if (!same(base.config[key], form.config[key])) (config as Record<string, unknown>)[key] = form.config[key];
  }
  const emails: Partial<EmailTemplates> = {};
  for (const id of Object.keys(form.emails) as EmailTemplateId[]) {
    if (!same(base.emails[id], form.emails[id])) emails[id] = form.emails[id];
  }
  return { config, emails };
}

export function hasReceiptSettingsChanges(c: ReceiptSettingsChanges): boolean {
  return Object.keys(c.config).length > 0 || Object.keys(c.emails).length > 0;
}

export function applyReceiptSettingsChanges(
  profile: AssociationProfile,
  changes: ReceiptSettingsChanges,
): AssociationProfile {
  const next: AssociationProfile = { ...profile };
  if (Object.keys(changes.config).length > 0) {
    next.receiptConfig = { ...resolveReceiptConfig(profile), ...changes.config };
  }
  if (Object.keys(changes.emails).length > 0) {
    next.emailTemplates = { ...resolveEmailTemplates(profile), ...changes.emails };
  }
  return next;
}

/** Il profilo è cambiato altrove: le voci non toccate prendono il valore nuovo, quelle toccate restano. */
export function rebaseReceiptSettingsForm(
  base: ReceiptSettingsForm,
  form: ReceiptSettingsForm,
  next: ReceiptSettingsForm,
): ReceiptSettingsForm {
  const config = { ...next.config };
  for (const key of configKeys(base.config, form.config)) {
    if (!same(base.config[key], form.config[key])) (config as Record<string, unknown>)[key] = form.config[key];
  }
  const emails = { ...next.emails };
  for (const id of Object.keys(form.emails) as EmailTemplateId[]) {
    if (!same(base.emails[id], form.emails[id])) emails[id] = form.emails[id];
  }
  return { config, emails };
}

export function insertToken(text: string, token: string): string {
  return text ? `${text} ${token}` : token;
}

export function parseOptions(text: string): string[] {
  return text
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

export interface DynamicFieldDraft {
  label: string;
  template: string;
  type: ReceiptDynamicFieldType;
  position: ReceiptDynamicFieldPosition;
  optionsText: string;
}

export function validateNewDynamicField(d: DynamicFieldDraft): { label?: MessageKey; options?: MessageKey } {
  if (!d.label.trim()) return { label: 'settings.receipts.fields.labelRequired' };
  if (d.type === 'editable_select' && parseOptions(d.optionsText).length === 0) {
    return { options: 'settings.receipts.fields.optionsRequired' };
  }
  return {};
}

export function buildDynamicField(d: DynamicFieldDraft, id: string): ReceiptDynamicField {
  const options = d.type === 'editable_select' ? parseOptions(d.optionsText) : undefined;
  return {
    id,
    label: d.label.trim(),
    valueTemplate: d.template.trim() || (options && options.length > 0 ? options[0] : '{{anno}}'),
    fieldType: d.type,
    options,
    position: d.position,
    enabled: true,
  };
}

export function validateCustomLine(label: string, value: string): { label?: MessageKey; value?: MessageKey } {
  if (!label.trim()) return { label: 'settings.receipts.lines.labelRequired' };
  if (!value.trim()) return { value: 'settings.receipts.lines.valueRequired' };
  return {};
}

/** Dati per l'anteprima: il primo socio vero se c'è, altrimenti un esempio realistico (come prima). */
export function samplePlaceholderContext(
  profile: AssociationProfile,
  member: Member | undefined,
  today: string,
): ReceiptPlaceholderContext {
  return {
    socio: member?.childName || 'Marco Rossi',
    genitore: member?.parentName || 'Laura Bianchi',
    cf_genitore: member?.parentFiscalCode || 'BNCLRA82M45F205Z',
    cf_socio: member?.childFiscalCode || 'RSSMRC16D12F205K',
    indirizzo_socio: member?.childAddress || 'Via Roma 24, 54100 Massa (MS)',
    tessera: member?.membershipCardNumber || `AC-${profile.activeYear}-042`,
    assicurazione: member?.insuranceType || 'Gold',
    attivita: `Campus Outdoor & Tesseramento ${profile.activeYear}`,
    importo: 120,
    metodo_pagamento: 'Bonifico Bancario',
    data: today,
    numero_ricevuta: `${profile.activeYear}/R-104`,
    anno: profile.activeYear,
    asd_nome: profile.name,
    asd_cf: profile.fiscalCode,
    asd_iban: profile.iban,
    asd_affiliazione: profile.affiliation,
    presidente: profile.president,
  };
}

export interface PreviewField {
  label: string;
  value: string;
}

export function resolvePreviewFields(
  fields: readonly ReceiptDynamicField[],
  ctx: ReceiptPlaceholderContext,
): { header: PreviewField[]; table: PreviewField[]; footer: PreviewField[] } {
  const at = (position: ReceiptDynamicFieldPosition) =>
    fields
      .filter((f) => f.enabled && f.position === position)
      .map((f) => ({ label: f.label, value: resolveDynamicTextPlaceholders(f.valueTemplate, ctx) }))
      .filter((f) => f.value.trim() !== '');
  return { header: at('header_box'), table: at('table_row'), footer: at('footer_box') };
}

export function previewBadgeTitle(config: ReceiptTemplateConfig, docType: PreviewDocType): string {
  if (docType === 'ricevuta') return config.documentTitleReceipt || 'Ricevuta Non Fiscale';
  if (docType === 'preventivo') return config.documentTitleQuote || 'Preventivo Quota';
  return config.documentTitleReminder || 'Promemoria Saldo';
}

export function addDiscountLabel(labels: readonly string[], label: string): { labels: string[]; added: boolean } {
  const trimmed = label.trim();
  if (!trimmed || labels.some((l) => l.trim().toLowerCase() === trimmed.toLowerCase())) {
    return { labels: [...labels], added: false };
  }
  return { labels: [trimmed, ...labels], added: true };
}

export function removeDiscountLabel(labels: readonly string[], label: string): string[] {
  return labels.filter((l) => l !== label);
}

export function defaultReceiptConfig(): ReceiptTemplateConfig {
  return {
    ...DEFAULT_RECEIPT_CONFIG,
    layoutTemplate: 'standard',
    customLines: [],
    dynamicFields: DEFAULT_DYNAMIC_FIELDS.map((f) => ({ ...f })),
    stampOverlay: { ...DEFAULT_STAMP_OVERLAY },
    signatureOverlay: { ...DEFAULT_SIGNATURE_OVERLAY },
  };
}

export function defaultEmailTemplates(): EmailTemplates {
  return {
    ricevuta_evento: { ...DEFAULT_EMAIL_TEMPLATES.ricevuta_evento },
    ricevuta_tessera: { ...DEFAULT_EMAIL_TEMPLATES.ricevuta_tessera },
    ricevuta_doposcuola: { ...DEFAULT_EMAIL_TEMPLATES.ricevuta_doposcuola },
    ricevuta_gadget: { ...DEFAULT_EMAIL_TEMPLATES.ricevuta_gadget },
    modulo_iscrizione_da_firmare: { ...DEFAULT_EMAIL_TEMPLATES.modulo_iscrizione_da_firmare },
  };
}
