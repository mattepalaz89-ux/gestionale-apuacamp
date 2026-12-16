// Impostazioni › Ricevute ed email (pacchetto D-6, RCF-08…RCF-17, IMP-18): modello del documento, testi, campi,
// timbro e firma, modelli email e diciture sconto, con l'anteprima dal vivo. Prende il posto di ReceiptConfigView.
// Subito, con «Annulla»: modello, immagini di timbro e firma, diciture sconto, valori predefiniti.
// Con «Salva le modifiche»: testi, campi, righe, posizione di timbro e firma, modelli email; si salva solo ciò
// che è cambiato, partendo dal profilo più recente (due persone sullo stesso account).
import { useEffect, useRef, useState, type JSX, type KeyboardEvent } from 'react';
import { Download, Printer, RotateCcw, Save, Undo2 } from 'lucide-react';
import type { AssociationProfile, Member, ReceiptLayoutTemplateId, ReceiptTemplateConfig } from '../types';
import {
  RECEIPT_LAYOUT_TEMPLATES,
  compressImageFileToDataUrl,
  exportReceiptToPdfWithOverlays,
  generateDigitalAsdStampDataUrl,
  generateDigitalSignatureDataUrl,
  getReceiptLayoutTemplateMeta,
  resolveReceiptConfig,
} from '../utils/formAndReceiptTemplates';
import { mergeSavedDiscountLabels } from '../utils/finance';
import { todayIso } from '../utils/dates';
import { Button } from '../ui/Button';
import { MoreMenu } from '../ui/MoreMenu';
import { StatusBadge } from '../ui/StatusBadge';
import { useToast } from '../ui/Toast';
import { t, type MessageKey } from '../i18n';
import {
  addDiscountLabel,
  applyReceiptSettingsChanges,
  defaultEmailTemplates,
  defaultReceiptConfig,
  hasReceiptSettingsChanges,
  previewBadgeTitle,
  rebaseReceiptSettingsForm,
  receiptSettingsChanges,
  receiptSettingsFormFor,
  removeDiscountLabel,
  resolvePreviewFields,
  samplePlaceholderContext,
  type EmailTemplates,
  type PreviewDocType,
  type ReceiptTab,
} from './receiptSettingsPage';
import { LayoutThumbnail, ReceiptPreview } from './ReceiptPreview';
import { ReceiptTextsTab } from './ReceiptTextsTab';
import { ReceiptFieldsTab } from './ReceiptFieldsTab';
import { ReceiptStampTab, type ImageKind } from './ReceiptStampTab';
import { ReceiptEmailTab } from './ReceiptEmailTab';
import { DiscountLabelsTab } from './DiscountLabelsTab';

const TABS: readonly ReceiptTab[] = ['texts', 'fields', 'stamp', 'email', 'discounts'];
const DOC_TYPES: readonly PreviewDocType[] = ['ricevuta', 'preventivo', 'sollecito'];

const CARD_CLASS = 'flex flex-col gap-4 rounded-card border border-border bg-surface p-4';
const SEGMENT_CLASS = 'inline-flex min-h-11 items-center rounded-control px-3 text-sm font-medium';

export interface ReceiptSettingsSectionProps {
  profile: AssociationProfile;
  members: Member[];
  /** Applica la modifica al profilo più recente (due persone sullo stesso account). */
  onChangeProfile(label: string, update: (profile: AssociationProfile) => AssociationProfile): void;
  onOpenSampleReceiptModal(): void;
  /** Dalla ricerca o dalla guida: apri una scheda (cambia a ogni richiesta). */
  tabRequest: { tab: ReceiptTab; seq: number } | null;
}

export function ReceiptSettingsSection(props: ReceiptSettingsSectionProps): JSX.Element {
  const { profile, onChangeProfile } = props;
  const toast = useToast();
  const [{ base, form }, setState] = useState(() => {
    const initial = receiptSettingsFormFor(profile);
    return { base: initial, form: initial };
  });
  const [tab, setTab] = useState<ReceiptTab>('texts');
  const [docType, setDocType] = useState<PreviewDocType>('ricevuta');
  const [exporting, setExporting] = useState(false);
  const tabRefs = useRef<Partial<Record<ReceiptTab, HTMLButtonElement | null>>>({});

  // Il profilo è cambiato (salvataggio qui, azione subito o altro dispositivo): le voci non toccate si aggiornano.
  useEffect(() => {
    const next = receiptSettingsFormFor(profile);
    setState((s) => ({ base: next, form: rebaseReceiptSettingsForm(s.base, s.form, next) }));
  }, [profile]);

  const requestSeq = props.tabRequest?.seq;
  useEffect(() => {
    if (!props.tabRequest) return;
    setTab(props.tabRequest.tab);
    const el = tabRefs.current[props.tabRequest.tab];
    el?.focus();
    el?.scrollIntoView?.({ block: 'start' });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [requestSeq]);

  const config = form.config;
  const setConfig = (update: (c: ReceiptTemplateConfig) => ReceiptTemplateConfig) =>
    setState((s) => ({ ...s, form: { ...s.form, config: update(s.form.config) } }));
  const setEmails = (update: (e: EmailTemplates) => EmailTemplates) =>
    setState((s) => ({ ...s, form: { ...s.form, emails: update(s.form.emails) } }));

  const changes = receiptSettingsChanges(base, form);
  const dirty = hasReceiptSettingsChanges(changes);

  const save = () => {
    if (!dirty) return;
    const inverse = receiptSettingsChanges(form, base);
    onChangeProfile('Ricevute ed email', (p) => applyReceiptSettingsChanges(p, changes));
    toast.show({
      message: t('settings.receipts.save.saved'),
      tone: 'success',
      undo: () =>
        onChangeProfile('Annullate modifiche a ricevute ed email', (p) => applyReceiptSettingsChanges(p, inverse)),
    });
  };

  const discard = () => {
    setState((s) => ({ ...s, form: s.base }));
    toast.show({ message: t('settings.receipts.save.discarded'), tone: 'info' });
  };

  // — Modello del documento: subito, con «Annulla».
  const activeLayout: ReceiptLayoutTemplateId = resolveReceiptConfig(profile).layoutTemplate || 'standard';
  const chooseLayout = (id: ReceiptLayoutTemplateId) => {
    if (id === activeLayout) return;
    const before = activeLayout;
    const setLayout = (layout: ReceiptLayoutTemplateId) => (p: AssociationProfile) => ({
      ...p,
      receiptConfig: { ...resolveReceiptConfig(p), layoutTemplate: layout },
    });
    onChangeProfile('Modello di layout PDF', setLayout(id));
    toast.show({
      message: t('settings.receipts.layout.changed', { name: getReceiptLayoutTemplateMeta(id).name }),
      tone: 'success',
      undo: () => onChangeProfile('Modello di layout PDF', setLayout(before)),
    });
  };

  // — Timbro e firma: le immagini si salvano subito, con «Annulla».
  const setImage = (kind: ImageKind, url: string | undefined, message: MessageKey) => {
    const imgKey = kind === 'stamp' ? 'stampImageDataUrl' : 'signatureImageDataUrl';
    const showKey = kind === 'stamp' ? 'showStamp' : 'showSignature';
    const before = { url: profile[imgKey], show: resolveReceiptConfig(profile)[showKey] };
    const label = kind === 'stamp' ? "Timbro dell'ASD" : 'Firma del Presidente';
    onChangeProfile(label, (p) => ({
      ...p,
      [imgKey]: url,
      ...(url ? { receiptConfig: { ...resolveReceiptConfig(p), [showKey]: true } } : {}),
    }));
    toast.show({
      message: t(message),
      tone: 'success',
      undo: () =>
        onChangeProfile(label, (p) => ({
          ...p,
          [imgKey]: before.url,
          receiptConfig: { ...resolveReceiptConfig(p), [showKey]: before.show },
        })),
    });
  };

  const uploadImage = (kind: ImageKind, file: File) => {
    compressImageFileToDataUrl(file, 400, kind === 'stamp' ? 240 : 200)
      .then((url) =>
        setImage(
          kind,
          url,
          kind === 'stamp' ? 'settings.receipts.stamp.stampUploaded' : 'settings.receipts.stamp.signUploaded',
        ),
      )
      .catch(() => toast.show({ message: t('settings.receipts.stamp.imageError'), tone: 'danger' }));
  };

  const generateImage = (kind: ImageKind) => {
    if (kind === 'stamp') {
      const url = generateDigitalAsdStampDataUrl(profile.name, profile.fiscalCode, profile.affiliation);
      if (url) setImage('stamp', url, 'settings.receipts.stamp.stampGenerated');
      return;
    }
    if (!profile.president?.trim()) {
      toast.show({ message: t('settings.receipts.stamp.needPresident'), tone: 'info' });
      return;
    }
    const url = generateDigitalSignatureDataUrl(profile.president);
    if (url) setImage('signature', url, 'settings.receipts.stamp.signGenerated');
  };

  // — Diciture sconto: subito; togliere ha «Annulla».
  const labels = mergeSavedDiscountLabels(profile.savedDiscountLabels);
  const addLabel = (label: string): boolean => {
    if (!addDiscountLabel(labels, label).added) {
      toast.show({ message: t('settings.receipts.discounts.exists', { label }), tone: 'info' });
      return false;
    }
    onChangeProfile('Dicitura sconto', (p) => ({
      ...p,
      savedDiscountLabels: addDiscountLabel(mergeSavedDiscountLabels(p.savedDiscountLabels), label).labels,
    }));
    toast.show({ message: t('settings.receipts.discounts.added', { label }), tone: 'success' });
    return true;
  };
  const removeLabel = (label: string) => {
    const index = labels.indexOf(label);
    onChangeProfile('Dicitura sconto', (p) => ({
      ...p,
      savedDiscountLabels: removeDiscountLabel(mergeSavedDiscountLabels(p.savedDiscountLabels), label),
    }));
    toast.show({
      message: t('settings.receipts.discounts.removed', { label }),
      tone: 'success',
      undo: () =>
        onChangeProfile('Dicitura sconto', (p) => {
          const cur = mergeSavedDiscountLabels(p.savedDiscountLabels);
          if (cur.includes(label)) return p;
          const at = Math.min(Math.max(index, 0), cur.length);
          return { ...p, savedDiscountLabels: [...cur.slice(0, at), label, ...cur.slice(at)] };
        }),
    });
  };

  // — Valori predefiniti: subito, con «Annulla» (le modifiche non salvate di quella parte si perdono).
  const resetConfig = () => {
    const before = profile.receiptConfig;
    setState((s) => ({ ...s, form: { ...s.form, config: s.base.config } }));
    onChangeProfile('Ripristino ricevute predefinite', (p) => ({ ...p, receiptConfig: defaultReceiptConfig() }));
    toast.show({
      message: t('settings.receipts.resetConfigDone'),
      tone: 'success',
      undo: () => onChangeProfile('Annullato ripristino ricevute', (p) => ({ ...p, receiptConfig: before })),
    });
  };
  const resetEmails = () => {
    const before = profile.emailTemplates;
    setState((s) => ({ ...s, form: { ...s.form, emails: s.base.emails } }));
    onChangeProfile('Ripristino email predefinite', (p) => ({ ...p, emailTemplates: defaultEmailTemplates() }));
    toast.show({
      message: t('settings.receipts.resetEmailsDone'),
      tone: 'success',
      undo: () => onChangeProfile('Annullato ripristino email', (p) => ({ ...p, emailTemplates: before })),
    });
  };

  // — Anteprima (mostra anche le modifiche non salvate) e PDF di prova.
  const sampleCtx = samplePlaceholderContext(profile, props.members[0], todayIso());
  const resolved = resolvePreviewFields(config.dynamicFields ?? [], sampleCtx);
  const badgeTitle = previewBadgeTitle(config, docType);
  const previewLayout: ReceiptLayoutTemplateId = config.layoutTemplate || 'standard';

  const downloadSample = async () => {
    setExporting(true);
    try {
      await exportReceiptToPdfWithOverlays({
        fileName: `Modello_Ricevuta_${profile.name.replace(/\s+/g, '_')}_${profile.activeYear}.pdf`,
        badgeTitle,
        receiptNumber: String(sampleCtx.numero_ricevuta),
        docDate: String(sampleCtx.data),
        docType,
        profile,
        config,
        placeholderCtx: sampleCtx,
        activityTitle: String(sampleCtx.attivita),
        amount: Number(sampleCtx.importo || 120),
        paymentMethod: String(sampleCtx.metodo_pagamento),
        resolvedHeaderDynamic: resolved.header,
        resolvedTableDynamic: resolved.table,
        resolvedFooterDynamic: resolved.footer,
        stampDataUrl: profile.stampImageDataUrl,
        signatureDataUrl: profile.signatureImageDataUrl,
      });
      toast.show({ message: t('settings.receipts.preview.pdfDone'), tone: 'success' });
    } catch {
      toast.show({ message: t('settings.receipts.preview.pdfError'), tone: 'danger' });
    } finally {
      setExporting(false);
    }
  };

  const onTabKey = (e: KeyboardEvent<HTMLButtonElement>) => {
    const i = TABS.indexOf(tab);
    let next: ReceiptTab | null = null;
    if (e.key === 'ArrowRight') next = TABS[(i + 1) % TABS.length];
    else if (e.key === 'ArrowLeft') next = TABS[(i - 1 + TABS.length) % TABS.length];
    else if (e.key === 'Home') next = TABS[0];
    else if (e.key === 'End') next = TABS[TABS.length - 1];
    if (!next) return;
    e.preventDefault();
    setTab(next);
    tabRefs.current[next]?.focus();
  };

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <p className="max-w-prose text-base text-muted-foreground">{t('settings.receipts.intro')}</p>
        <MoreMenu
          label={t('settings.receipts.more')}
          items={[
            {
              id: 'reset-config',
              domId: 'btn-receipts-reset-config',
              label: t('settings.receipts.resetConfig'),
              icon: RotateCcw,
              onSelect: resetConfig,
            },
            {
              id: 'reset-emails',
              domId: 'btn-receipts-reset-emails',
              label: t('settings.receipts.resetEmails'),
              icon: RotateCcw,
              onSelect: resetEmails,
            },
          ]}
        />
      </div>

      <section
        id="receipt-layout-template-selector"
        className={CARD_CLASS}
        aria-labelledby="receipt-layout-title"
        data-testid="receipt-layout"
      >
        <div className="flex flex-col gap-1">
          <h2 id="receipt-layout-title" className="text-lg font-semibold">
            {t('settings.receipts.layout.title')}
          </h2>
          <p className="text-sm text-muted-foreground">{t('settings.receipts.layout.hint')}</p>
        </div>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
          {RECEIPT_LAYOUT_TEMPLATES.map((tpl) => {
            const selected = tpl.id === activeLayout;
            return (
              <button
                key={tpl.id}
                id={`btn-layout-template-${tpl.id}`}
                type="button"
                aria-pressed={selected}
                onClick={() => chooseLayout(tpl.id)}
                className={`flex flex-col gap-3 rounded-card border p-3 text-left ${
                  selected ? 'border-primary bg-surface-muted' : 'border-border bg-surface'
                }`}
              >
                <LayoutThumbnail id={tpl.id} />
                <span className="flex flex-wrap items-center gap-2">
                  <span className="text-base font-semibold">{tpl.name}</span>
                  {selected && <StatusBadge tone="success">{t('settings.receipts.layout.active')}</StatusBadge>}
                </span>
                <span className="text-sm font-medium">{tpl.subtitle}</span>
                <span className="text-sm text-muted-foreground">{tpl.description}</span>
                <span className="text-sm text-muted-foreground">
                  {t('settings.receipts.layout.idealFor', { text: tpl.recommendedFor })}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-12">
        <section className={`${CARD_CLASS} xl:col-span-7`} aria-label={t('settings.receipts.tabs.label')}>
          <div
            role="tablist"
            aria-label={t('settings.receipts.tabs.label')}
            className="flex flex-wrap gap-1 border-b border-border pb-2"
          >
            {TABS.map((key) => (
              <button
                key={key}
                ref={(el) => {
                  tabRefs.current[key] = el;
                }}
                id={`tab-receipt-${key}`}
                type="button"
                role="tab"
                aria-selected={tab === key}
                aria-controls="panel-receipt-settings"
                tabIndex={tab === key ? 0 : -1}
                onClick={() => setTab(key)}
                onKeyDown={onTabKey}
                className={`${SEGMENT_CLASS} ${tab === key ? 'bg-primary text-on-primary' : 'text-foreground'}`}
              >
                {t(`settings.receipts.tabs.${key}` as MessageKey)}
              </button>
            ))}
          </div>

          {tab !== 'discounts' && (
            <div
              className="flex flex-wrap items-center justify-between gap-3 rounded-control bg-surface-muted p-3"
              data-testid="receipt-save-bar"
            >
              <p className="text-sm font-medium" role="status">
                {dirty ? t('settings.receipts.save.dirty') : t('settings.receipts.save.clean')}
              </p>
              <div className="flex flex-wrap gap-2">
                <Button id="btn-receipt-discard" variant="ghost" icon={Undo2} disabled={!dirty} onClick={discard}>
                  {t('settings.receipts.save.discard')}
                </Button>
                <Button id="btn-receipt-save" icon={Save} disabled={!dirty} onClick={save}>
                  {t('settings.receipts.save.save')}
                </Button>
              </div>
            </div>
          )}

          <div id="panel-receipt-settings" role="tabpanel" aria-labelledby={`tab-receipt-${tab}`} tabIndex={-1}>
            {tab === 'texts' && <ReceiptTextsTab config={config} onChange={setConfig} />}
            {tab === 'fields' && <ReceiptFieldsTab config={config} onChange={setConfig} />}
            {tab === 'stamp' && (
              <ReceiptStampTab
                config={config}
                onChange={setConfig}
                stampDataUrl={profile.stampImageDataUrl}
                signatureDataUrl={profile.signatureImageDataUrl}
                onUpload={uploadImage}
                onGenerate={generateImage}
                onDrawn={(url) => setImage('signature', url, 'settings.receipts.stamp.signDrawn')}
                onRemove={(kind) =>
                  setImage(
                    kind,
                    undefined,
                    kind === 'stamp' ? 'settings.receipts.stamp.stampRemoved' : 'settings.receipts.stamp.signRemoved',
                  )
                }
              />
            )}
            {tab === 'email' && <ReceiptEmailTab emails={form.emails} onChange={setEmails} />}
            {tab === 'discounts' && <DiscountLabelsTab labels={labels} onAdd={addLabel} onRemove={removeLabel} />}
          </div>
        </section>

        <section
          className={`${CARD_CLASS} xl:sticky xl:top-4 xl:col-span-5`}
          aria-labelledby="receipt-preview-title"
          data-testid="receipt-preview"
        >
          <div className="flex flex-col gap-1">
            <h2 id="receipt-preview-title" className="text-lg font-semibold">
              {t('settings.receipts.preview.title')}
            </h2>
            <p className="text-sm text-muted-foreground">{t('settings.receipts.preview.note')}</p>
          </div>
          <div
            role="group"
            aria-label={t('settings.receipts.preview.docType')}
            className="flex flex-wrap gap-1 rounded-control bg-surface-muted p-1"
          >
            {DOC_TYPES.map((d) => (
              <button
                key={d}
                id={`btn-preview-${d}`}
                type="button"
                aria-pressed={docType === d}
                onClick={() => setDocType(d)}
                className={`${SEGMENT_CLASS} ${docType === d ? 'bg-surface text-foreground' : 'text-muted-foreground'}`}
              >
                {t(`settings.receipts.preview.${d}` as MessageKey)}
              </button>
            ))}
          </div>
          <div className="min-w-0 overflow-x-auto">
            <ReceiptPreview
              config={config}
              profile={profile}
              activeLayoutTemplate={previewLayout}
              badgeTitle={badgeTitle}
              previewDocType={docType}
              sampleCtx={sampleCtx}
              resolvedHeaderDynamic={resolved.header}
              resolvedTableDynamic={resolved.table}
              resolvedFooterDynamic={resolved.footer}
              stampDataUrl={profile.stampImageDataUrl}
              signatureDataUrl={profile.signatureImageDataUrl}
              stampOverlay={config.stampOverlay!}
              signatureOverlay={config.signatureOverlay!}
            />
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              id="btn-receipt-sample-pdf"
              icon={Download}
              loading={exporting}
              onClick={() => void downloadSample()}
            >
              {t('settings.receipts.preview.samplePdf')}
            </Button>
            <Button
              id="btn-receipt-sample-modal"
              variant="secondary"
              icon={Printer}
              onClick={props.onOpenSampleReceiptModal}
            >
              {t('settings.receipts.preview.sampleModal')}
            </Button>
          </div>
        </section>
      </div>
    </div>
  );
}
