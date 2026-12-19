// Pacchetto D-7 — finestra di emissione di ricevute, preventivi e solleciti (inventario §10.1, RCV-01…RCV-14).
// Si apre da socio, tessera, iscrizione, ordine gadget, movimento di cassa o dal registro. Il numero si registra
// solo con «Scarica PDF» o con l'invio per email; le altre scelte restano in questa finestra, salvo il modello
// del documento, le diciture sconto e i modelli email, che si salvano subito sul profilo più recente con «Annulla».
import { useEffect, useId, useState, type JSX } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  ExternalLink,
  FilePlus2,
  ListOrdered,
  Mail,
  Printer,
  Settings,
  SlidersHorizontal,
} from 'lucide-react';
import type {
  AssociationProfile,
  CashTransaction,
  EmailTemplateId,
  EventBooking,
  EventItem,
  GadgetItem,
  GadgetOrder,
  IssuedReceipt,
  Member,
  ReceiptLayoutTemplateId,
  ReceiptLineItem,
  ReceiptTemplateConfig,
} from '../types';
import { calculateMultiItemReceiptTotals, formatEuro, mergeSavedDiscountLabels } from '../utils/finance';
import { generateReceiptEmailLink } from '../utils/export';
import {
  DEFAULT_DYNAMIC_FIELDS,
  DEFAULT_SIGNATURE_OVERLAY,
  DEFAULT_STAMP_OVERLAY,
  downloadPdfBlob,
  generateReceiptPdfBlobWithOverlays,
  getReceiptLayoutTemplateMeta,
  resolveDynamicTextPlaceholders,
  resolveEmailTemplates,
  resolveReceiptConfig,
  type ReceiptPlaceholderContext,
} from '../utils/formAndReceiptTemplates';
import { googleSignIn, sendGmailMessageWithAttachment, uploadFileToDrive } from '../services/googleWorkspace';
import { formatIsoToDisplay, todayIso } from '../utils/dates';
import type { VoucherUseMatch, VoucherUseRef } from '../vouchers/giftVouchers';
import { newId } from '../utils/ids';
import {
  calculatePreviousPaidSameYearForParticipant,
  extractReceiptYearFromDate,
  findDuplicateReceiptNumber,
  isTaxDeductionClausePresent,
  validateReceiptFor730,
} from '../utils/receipts';
import { applyReceiptSettingsChanges, receiptSettingsChanges } from '../settings/receiptSettingsPage';
import { SidePanel } from '../ui/SidePanel';
import { Button } from '../ui/Button';
import { CONTROL_CLASS, Field } from '../ui/Field';
import { Icon } from '../ui/Icon';
import { MoreMenu, type MoreMenuItem } from '../ui/MoreMenu';
import { StatusBadge } from '../ui/StatusBadge';
import { useToast } from '../ui/Toast';
import { t, type MessageKey } from '../i18n';
import {
  buildIssuedReceipt,
  emailTemplateForItems,
  initialReceiptDraft,
  proposedReceiptNumber,
  quickLineItem,
  receiptParties,
  receiptPdfFileName,
  type DiscountKind,
  type QuickLineKind,
  type ReceiptContext,
  type ReceiptDocType,
} from './receiptIssue';
import { ReceiptDocument, type ResolvedReceiptField } from './ReceiptDocument';
import { ReceiptLinesEditor } from './ReceiptLinesEditor';
import { ReceiptCustomizeSection } from './ReceiptCustomizeSection';
import { ReceiptEmailSection } from './ReceiptEmailSection';

const DOC_TYPES: readonly ReceiptDocType[] = ['ricevuta', 'preventivo', 'sollecito'];
const PAYMENT_METHODS = ['Bonifico', 'PayPal', 'Carta', 'POS', 'Contanti'] as const;
const OTHER_METHOD = '__altro__';
const GROUP_CLASS = 'flex flex-col gap-4 rounded-card border border-border p-4';

export interface ReceiptIssuePanelProps {
  onClose(): void;
  member?: Member;
  booking?: EventBooking;
  transaction?: CashTransaction;
  gadgetOrder?: GadgetOrder;
  existingReceipt?: IssuedReceipt | null;
  initialOpenGmailPanel?: boolean;
  receipts: IssuedReceipt[];
  events: EventItem[];
  gadgets: GadgetItem[];
  googleUserEmail?: string | null;
  profile: AssociationProfile;
  onChangeProfile(label: string, update: (profile: AssociationProfile) => AssociationProfile): void;
  onChangeMember(label: string, memberId: string, update: (member: Member) => Member): void;
  /** Pacchetto E-2: credito dei buoni regalo del socio della ricevuta. */
  voucherCredit?: number;
  /** Scala dal credito dei buoni regalo; restituisce gli id degli usi creati (null se non basta). */
  onUseVouchers?(memberId: string, amount: number, ref: VoucherUseRef): string[] | null;
  /** Toglie gli usi indicati (per «Annulla»). */
  onReleaseVouchers?(match: VoucherUseMatch): void;
  onIssueReceipt(receipt: IssuedReceipt): void;
  /** Collega il PDF caricato su Drive alla ricevuta, senza toccare gli altri campi. */
  onUpdateReceiptDriveLink(receiptId: string, driveFileId: string, driveUrl?: string): void;
  /** Dopo l'invio con Gmail: segna l'email come inviata sull'iscrizione o sull'ordine. */
  onMarkEmailSent(target: { bookingId?: string; gadgetOrderId?: string }): void;
  onOpenRegistry(): void;
  onOpenSettings(): void;
  onOpenStampSettings(): void;
}

const resolveFields = (
  fields: ReceiptTemplateConfig['dynamicFields'],
  position: string,
  value: (id: string, template: string) => string,
): ResolvedReceiptField[] =>
  (fields || [])
    .filter((f) => f.enabled && f.position === position)
    .map((f) => ({ label: f.label, value: value(f.id, f.valueTemplate) }))
    .filter((f) => f.value.trim() !== '');

export function ReceiptIssuePanel(props: ReceiptIssuePanelProps): JSX.Element {
  const id = useId();
  const toast = useToast();
  const { profile, receipts, member, booking, transaction, gadgetOrder } = props;
  const ctx: ReceiptContext = {
    member,
    booking,
    transaction,
    gadgetOrder,
    existingReceipt: props.existingReceipt,
    receipts,
    profile,
  };

  // La finestra si monta a ogni apertura: lo stato iniziale si calcola una volta sola.
  const [initial] = useState(() => initialReceiptDraft(ctx, todayIso(), newId));
  const [docType, setDocType] = useState<ReceiptDocType>(initial.docType);
  const [docDate, setDocDate] = useState(initial.docDate);
  const [receiptNumber, setReceiptNumber] = useState(initial.receiptNumber);
  const [loadedReceiptId, setLoadedReceiptId] = useState<string | null>(initial.loadedReceiptId);
  const [isManualNumber, setIsManualNumber] = useState(false);
  const [pending, setPending] = useState<'download' | 'gmail' | null>(null);
  const [lineItems, setLineItems] = useState<ReceiptLineItem[]>(initial.lineItems);
  const [paymentMethod, setPaymentMethod] = useState(initial.paymentMethod);
  const [discountType, setDiscountType] = useState<DiscountKind>(initial.discountType);
  const [discountValue, setDiscountValue] = useState(initial.discountValue);
  const [discountLabel, setDiscountLabel] = useState(initial.discountLabel);
  const [voucherApplied, setVoucherApplied] = useState(initial.voucherApplied);
  const [dynamicOverrides, setDynamicOverrides] = useState<Record<string, string>>({});
  const [baseConfig] = useState<ReceiptTemplateConfig>(() => resolveReceiptConfig(profile));
  const [config, setConfig] = useState<ReceiptTemplateConfig>(baseConfig);
  const [customizeOpen, setCustomizeOpen] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [emailOpen, setEmailOpen] = useState(false);
  const [emailTemplateId, setEmailTemplateId] = useState<EmailTemplateId>(initial.emailTemplateId);
  const [recipient, setRecipient] = useState('');
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [sending, setSending] = useState(false);
  const [gmailError, setGmailError] = useState<string | null>(null);

  const loaded = loadedReceiptId
    ? receipts.find((r) => r.id === loadedReceiptId) || props.existingReceipt || null
    : null;
  const parties = receiptParties(ctx, loaded);
  const docYear = extractReceiptYearFromDate(docDate, profile.activeYear);
  const totals = calculateMultiItemReceiptTotals({
    items: lineItems,
    discountType,
    discountValue,
    voucherUsed: voucherApplied,
  });
  const selectedItems = lineItems.filter((i) => i.enabled);
  const activityTitle =
    selectedItems.length > 0
      ? selectedItems.map((i) => i.title).join(' + ')
      : `Quota Associativa ${profile.activeYear}`;
  const netAmount = totals.netTotal;

  const placeholderCtx: ReceiptPlaceholderContext = {
    socio: parties.childName,
    genitore: parties.parentName,
    cf_genitore: parties.parentFiscalCode || 'Registrato agli atti',
    cf_socio: parties.childFiscalCode || 'Registrato agli atti',
    indirizzo_socio: parties.address,
    tessera: member?.membershipCardNumber || 'In corso di rilascio',
    scadenza_tessera: member?.expiryDate || `31/12/${profile.activeYear}`,
    assicurazione: parties.insuranceType,
    attivita: activityTitle,
    importo: netAmount,
    totale_lordo: formatEuro(totals.grossTotal),
    sconto_dicitura: discountLabel || 'Agevolazione / Sconto',
    sconto_importo: formatEuro(totals.discountAmount),
    buono_importo: formatEuro(totals.voucherApplied),
    metodo_pagamento: paymentMethod,
    data: formatIsoToDisplay(docDate),
    numero_ricevuta: receiptNumber,
    anno: profile.activeYear,
    asd_nome: profile.name,
    asd_cf: profile.fiscalCode,
    asd_iban: profile.iban,
    asd_affiliazione: profile.affiliation,
    presidente: profile.president,
  };

  const dynamicFields = config.dynamicFields || DEFAULT_DYNAMIC_FIELDS;
  const editableFields = dynamicFields.filter((f) => f.enabled && f.fieldType !== 'auto_variable');
  const fieldValue = (fieldId: string, template: string) =>
    resolveDynamicTextPlaceholders(dynamicOverrides[fieldId] ?? template, placeholderCtx);
  const resolvedHeaderDynamic = resolveFields(dynamicFields, 'header_box', fieldValue);
  const resolvedTableDynamic = resolveFields(dynamicFields, 'table_row', fieldValue);
  const resolvedFooterDynamic = resolveFields(dynamicFields, 'footer_box', fieldValue);
  const stampOverlay = { ...DEFAULT_STAMP_OVERLAY, ...(config.stampOverlay || {}) };
  const signatureOverlay = { ...DEFAULT_SIGNATURE_OVERLAY, ...(config.signatureOverlay || {}) };
  const stampDataUrl = profile.stampImageDataUrl;
  const signatureDataUrl = profile.signatureImageDataUrl;

  const badgeTitle =
    docType === 'ricevuta'
      ? config.documentTitleReceipt || 'Ricevuta Non Fiscale'
      : docType === 'preventivo'
        ? config.documentTitleQuote || 'Preventivo Quota'
        : config.documentTitleReminder || 'Promemoria Saldo';
  const pdfFileName = receiptPdfFileName(badgeTitle, parties.childName, docDate);

  const duplicate =
    docType === 'ricevuta'
      ? findDuplicateReceiptNumber(receipts, docYear, receiptNumber, loadedReceiptId || undefined)
      : undefined;
  const freeNumber = proposedReceiptNumber(receipts, 'ricevuta', docYear, profile.receiptNumberFormat);

  const is730 =
    docType === 'ricevuta' &&
    isTaxDeductionClausePresent({
      legalTaxClause: config.showLegalNotice ? config.legalTaxClause : '',
      introDeclarationText: config.showIntroDeclaration !== false ? config.introDeclarationText : '',
      activityDescriptionSubtext: config.activityDescriptionSubtext,
    });
  const warnings730 = is730
    ? validateReceiptFor730(
        {
          asdFiscalCode: profile.fiscalCode,
          payerName: parties.parentName,
          payerFiscalCode: parties.parentFiscalCode,
          participantName: parties.childName,
          participantFiscalCode: parties.childFiscalCode,
          participantBirthDate: parties.birthDate,
          description: activityTitle,
          amount: netAmount,
          issueDate: docDate,
          paymentMethod,
          previousPaidSameYearForParticipant: calculatePreviousPaidSameYearForParticipant(receipts, {
            year: docYear,
            excludeReceiptId: loadedReceiptId || undefined,
            memberId: parties.memberId,
            participantFiscalCode: parties.childFiscalCode,
            participantName: parties.childName,
          }),
        },
        profile.taxDeductionRules,
      ).warnings
    : [];

  const savedDiscountLabels = mergeSavedDiscountLabels(profile.savedDiscountLabels);
  const emailTemplates = resolveEmailTemplates(profile);

  // — Numero, data e tipo di documento.
  const changeDocType = (next: ReceiptDocType) => {
    setDocType(next);
    setPending(null);
    if (!isManualNumber) {
      setReceiptNumber(
        next === 'ricevuta' && loaded
          ? loaded.number
          : proposedReceiptNumber(receipts, next, docYear, profile.receiptNumberFormat),
      );
    }
  };
  const changeDocDate = (next: string) => {
    setDocDate(next);
    setPending(null);
    const year = Number(next.slice(0, 4)) || profile.activeYear;
    if (!isManualNumber && !loadedReceiptId) {
      setReceiptNumber(proposedReceiptNumber(receipts, docType, year, profile.receiptNumberFormat));
    }
  };
  const newDistinctReceipt = () => {
    setLoadedReceiptId(null);
    setIsManualNumber(false);
    setPending(null);
    setReceiptNumber(proposedReceiptNumber(receipts, 'ricevuta', docYear, profile.receiptNumberFormat));
  };

  // — Profilo: solo le voci toccate, sul profilo più recente.
  const persistDiscountLabel = () => {
    const clean = discountLabel.trim();
    if (!clean || discountType === 'none' || savedDiscountLabels.includes(clean)) return;
    props.onChangeProfile('Dicitura sconto', (p) => ({
      ...p,
      savedDiscountLabels: mergeSavedDiscountLabels(p.savedDiscountLabels, clean),
    }));
  };

  const changeLayout = (layout: ReceiptLayoutTemplateId) => {
    const before = config.layoutTemplate || 'standard';
    const setLayout = (value: ReceiptLayoutTemplateId) => (p: AssociationProfile) => ({
      ...p,
      receiptConfig: { ...resolveReceiptConfig(p), layoutTemplate: value },
    });
    setConfig((c) => ({ ...c, layoutTemplate: layout }));
    props.onChangeProfile('Modello di layout PDF', setLayout(layout));
    toast.show({
      message: t('receipts.issue.customize.layoutChanged', { name: getReceiptLayoutTemplateMeta(layout).name }),
      tone: 'success',
      undo: () => {
        setConfig((c) => ({ ...c, layoutTemplate: before }));
        props.onChangeProfile('Modello di layout PDF', setLayout(before));
      },
    });
  };

  const configForm = (c: ReceiptTemplateConfig) => ({ config: c, emails: emailTemplates });
  const configChanges = receiptSettingsChanges(configForm(baseConfig), configForm(config));
  delete configChanges.config.layoutTemplate; // già salvato subito
  const hasConfigChanges = Object.keys(configChanges.config).length > 0;

  const saveAsDefault = () => {
    const inverse = receiptSettingsChanges(configForm(config), configForm(baseConfig));
    delete inverse.config.layoutTemplate;
    props.onChangeProfile('Modello ricevuta', (p) =>
      applyReceiptSettingsChanges(p, { config: configChanges.config, emails: {} }),
    );
    toast.show({
      message: t('receipts.issue.customize.saved'),
      tone: 'success',
      undo: () =>
        props.onChangeProfile('Modello ricevuta', (p) =>
          applyReceiptSettingsChanges(p, { config: inverse.config, emails: {} }),
        ),
    });
  };

  // — Email.
  const fillTemplate = (templateId: EmailTemplateId) => {
    const tpl = emailTemplates[templateId] || emailTemplates.ricevuta_evento;
    setEmailTemplateId(templateId);
    setSubject(resolveDynamicTextPlaceholders(tpl.subjectTemplate, placeholderCtx));
    setBody(resolveDynamicTextPlaceholders(tpl.bodyTemplate, placeholderCtx));
  };
  const openEmail = () => {
    fillTemplate(emailTemplateForItems(lineItems));
    setRecipient(parties.parentEmail);
    setGmailError(null);
    setEmailOpen(true);
  };
  useEffect(() => {
    if (props.initialOpenGmailPanel) openEmail();
    // Solo all'apertura della finestra.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const saveEmailTemplate = () => {
    const templateId = emailTemplateId;
    const before = emailTemplates[templateId];
    const set = (subjectTemplate: string, bodyTemplate: string) => (p: AssociationProfile) => {
      const all = resolveEmailTemplates(p);
      return { ...p, emailTemplates: { ...all, [templateId]: { ...all[templateId], subjectTemplate, bodyTemplate } } };
    };
    props.onChangeProfile('Modello email', set(subject, body));
    toast.show({
      message: t('receipts.issue.email.templateSaved', { name: before.name }),
      tone: 'success',
      undo: () => props.onChangeProfile('Modello email', set(before.subjectTemplate, before.bodyTemplate)),
    });
  };

  // — Emissione: registro e PDF su Drive.
  const persistIssued = (pdfBlob: Blob) => {
    if (docType !== 'ricevuta') return;
    const receiptId = loadedReceiptId || newId('rec');
    const issued = buildIssuedReceipt({
      receiptId,
      receiptNumber,
      docYear,
      docDate,
      isManualNumber,
      loaded,
      receipts,
      parties,
      recipientEmail: recipient,
      forTaxDeduction: is730,
      amount: netAmount,
      paymentMethod,
      description: activityTitle,
      lineItems: selectedItems,
      context: ctx,
      nowIso: new Date().toISOString(),
    });
    props.onIssueReceipt(issued);
    setLoadedReceiptId(receiptId);
    if (props.googleUserEmail) {
      // Ristampa: aggiorna il PDF già presente su Drive invece di crearne una copia.
      void uploadFileToDrive({
        name: pdfFileName,
        content: pdfBlob,
        mimeType: 'application/pdf',
        category: 'contabilita_cassa',
        existingFileId: issued.driveFileId || undefined,
      })
        .then((uploaded) => {
          if (uploaded.id !== issued.driveFileId || uploaded.webViewLink !== issued.driveUrl) {
            props.onUpdateReceiptDriveLink(receiptId, uploaded.id, uploaded.webViewLink);
          }
        })
        .catch((err) => console.warn('Upload PDF ricevuta su Google Drive non riuscito:', err));
    }
  };

  const makePdf = () =>
    generateReceiptPdfBlobWithOverlays({
      fileName: pdfFileName,
      badgeTitle,
      receiptNumber,
      docDate,
      docType,
      profile,
      config,
      placeholderCtx,
      activityTitle,
      amount: netAmount,
      lineItems: selectedItems,
      discountLabel: discountLabel.trim() || undefined,
      discountAmount: totals.discountAmount,
      voucherApplied: totals.voucherApplied,
      paymentMethod,
      resolvedHeaderDynamic,
      resolvedTableDynamic,
      resolvedFooterDynamic,
      stampDataUrl,
      signatureDataUrl,
    });

  const download = async (force = false) => {
    if (duplicate && !force) {
      setPending('download');
      return;
    }
    setPending(null);
    persistDiscountLabel();
    setIsExporting(true);
    try {
      const pdf = await makePdf();
      downloadPdfBlob(pdf, pdfFileName);
      persistIssued(pdf);
      toast.show({
        message:
          docType === 'ricevuta'
            ? t('receipts.issue.downloaded', { number: receiptNumber })
            : t('receipts.issue.downloadedOther'),
        tone: 'success',
      });
    } catch (err) {
      console.error(err);
      toast.show({ message: t('receipts.issue.pdfError'), tone: 'danger' });
    } finally {
      setIsExporting(false);
    }
  };

  const send = async (force = false) => {
    if (!recipient.trim()) {
      setGmailError(t('receipts.issue.email.missingTo'));
      return;
    }
    if (duplicate && !force) {
      setPending('gmail');
      return;
    }
    setPending(null);
    persistDiscountLabel();
    setSending(true);
    setGmailError(null);
    try {
      const pdf = await makePdf();
      await sendGmailMessageWithAttachment({
        to: recipient.trim(),
        subject: subject.trim(),
        bodyText: body,
        attachmentFileName: pdfFileName,
        attachmentPdfBlob: pdf,
      });
      persistIssued(pdf);
      if (booking || gadgetOrder) props.onMarkEmailSent({ bookingId: booking?.id, gadgetOrderId: gadgetOrder?.id });
      setEmailOpen(false);
      toast.show({
        message:
          docType === 'ricevuta'
            ? t('receipts.issue.email.sent', { to: recipient.trim(), number: receiptNumber })
            : t('receipts.issue.email.sentOther', { to: recipient.trim() }),
        tone: 'success',
      });
    } catch (err) {
      console.error(err);
      setGmailError(err instanceof Error && err.message ? err.message : t('receipts.issue.email.error'));
    } finally {
      setSending(false);
    }
  };

  // — Buono regalo (pacchetto E-2): scalarlo dal credito del socio si può annullare.
  const balance = props.voucherCredit || 0;
  const scaleVoucher = () => {
    if (!member || !props.onUseVouchers) return;
    const applied = voucherApplied;
    const useIds = props.onUseVouchers(member.id, applied, {
      date: todayIso(),
      description: t('vouchers.use.receiptDescription', { name: parties.parentName || member.childName }),
      ...(loadedReceiptId ? { receiptId: loadedReceiptId } : {}),
    });
    if (!useIds) return;
    toast.show({
      message: t('receipts.issue.voucher.scaled', {
        amount: formatEuro(applied),
        name: member.childName,
        rest: formatEuro(Math.max(0, Number((balance - applied).toFixed(2)))),
      }),
      tone: 'success',
      undo: () => props.onReleaseVouchers?.({ useIds }),
    });
  };

  const emailHref = generateReceiptEmailLink({
    toEmail: parties.parentEmail,
    parentName: parties.parentName,
    childName: parties.childName,
    activityName: activityTitle,
    amount: netAmount,
    type: docType,
    receiptNumber,
    insuranceType: parties.insuranceType,
    association: profile,
  });

  const moreItems: MoreMenuItem[] = [
    ...(parties.parentEmail
      ? [
          {
            id: 'mail-client',
            label: t('receipts.issue.more.mailClient'),
            icon: ExternalLink,
            onSelect: () => {
              window.location.href = emailHref;
            },
          },
        ]
      : []),
    { id: 'registry', label: t('receipts.issue.more.registry'), icon: ListOrdered, onSelect: props.onOpenRegistry },
    { id: 'settings', label: t('receipts.issue.more.settings'), icon: Settings, onSelect: props.onOpenSettings },
  ];

  const methodValue = (PAYMENT_METHODS as readonly string[]).includes(paymentMethod) ? paymentMethod : OTHER_METHOD;
  const title = t(`receipts.issue.title.${docType}` as MessageKey, { name: parties.childName });

  return (
    <SidePanel
      open
      title={title}
      size="wide"
      onClose={props.onClose}
      footer={
        <>
          <Button id="btn-receipt-download" icon={Download} loading={isExporting} onClick={() => void download(false)}>
            {t(isExporting ? 'receipts.issue.downloading' : 'receipts.issue.download')}
          </Button>
          <Button id="btn-receipt-print" variant="secondary" icon={Printer} onClick={() => window.print()}>
            {t('receipts.issue.print')}
          </Button>
          <MoreMenu iconOnly label={t('receipts.issue.more.label')} items={moreItems} />
        </>
      }
    >
      <div className="flex flex-col gap-6 lg:grid lg:grid-cols-2 lg:items-start">
        <div className="no-print flex min-w-0 flex-col gap-6">
          <fieldset className="flex flex-col gap-2">
            <legend className="mb-2 text-sm font-medium">{t('receipts.issue.docType')}</legend>
            <div className="flex flex-wrap gap-2">
              {DOC_TYPES.map((d) => (
                <label
                  key={d}
                  className={`flex min-h-11 cursor-pointer items-center gap-2 rounded-control border px-3 ${
                    docType === d ? 'border-primary bg-primary-soft' : 'border-border'
                  }`}
                >
                  <input
                    type="radio"
                    name={`${id}-doc-type`}
                    className="size-5 shrink-0 accent-primary"
                    checked={docType === d}
                    onChange={() => changeDocType(d)}
                  />
                  {t(`receipts.issue.docTypes.${d}` as MessageKey)}
                </label>
              ))}
            </div>
          </fieldset>

          <div className="flex flex-col gap-2" data-testid="receipt-issue-status">
            {docType === 'ricevuta' && loaded ? (
              <div className="flex flex-wrap items-center gap-2">
                <StatusBadge tone={loaded.status === 'annullata' ? 'danger' : 'success'} icon={CheckCircle2}>
                  {t(loaded.status === 'annullata' ? 'receipts.issue.loadedCancelled' : 'receipts.issue.loaded', {
                    number: loaded.number,
                  })}
                </StatusBadge>
                <Button id="btn-receipt-new-distinct" variant="ghost" icon={FilePlus2} onClick={newDistinctReceipt}>
                  {t('receipts.issue.newDistinct')}
                </Button>
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">
                {t(docType === 'ricevuta' ? 'receipts.issue.numberHint' : 'receipts.issue.numberHintOther')}
              </p>
            )}
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <Field
              id="input-receipt-number"
              label={t(docType === 'ricevuta' ? 'receipts.issue.number' : 'receipts.issue.reference')}
            >
              {(c) => (
                <input
                  {...c}
                  className={`${CONTROL_CLASS} tabular-nums`}
                  value={receiptNumber}
                  onChange={(e) => {
                    setReceiptNumber(e.target.value);
                    setIsManualNumber(true);
                    setPending(null);
                  }}
                />
              )}
            </Field>
            <Field id="input-receipt-date" label={t('receipts.issue.date')}>
              {(c) => (
                <input
                  {...c}
                  type="date"
                  className={CONTROL_CLASS}
                  value={docDate}
                  onChange={(e) => changeDocDate(e.target.value)}
                />
              )}
            </Field>
            <Field id="select-receipt-method" label={t('receipts.issue.method')}>
              {(c) => (
                <select
                  {...c}
                  className={CONTROL_CLASS}
                  value={methodValue}
                  onChange={(e) => setPaymentMethod(e.target.value === OTHER_METHOD ? '' : e.target.value)}
                >
                  {PAYMENT_METHODS.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                  <option value={OTHER_METHOD}>{t('receipts.issue.methodOther')}</option>
                </select>
              )}
            </Field>
          </div>
          {methodValue === OTHER_METHOD && (
            <Field id="input-receipt-method-other" label={t('receipts.issue.methodOtherLabel')}>
              {(c) => (
                <input
                  {...c}
                  className={CONTROL_CLASS}
                  value={paymentMethod}
                  onChange={(e) => setPaymentMethod(e.target.value)}
                />
              )}
            </Field>
          )}

          {pending && duplicate && (
            <div
              role="alert"
              data-testid="receipt-duplicate-notice"
              className="flex flex-col gap-3 rounded-card border border-border bg-danger-soft p-4"
            >
              <p className="flex items-start gap-2 text-sm">
                <Icon icon={AlertTriangle} />
                <span>
                  {t('receipts.issue.duplicate.text', {
                    number: receiptNumber,
                    year: docYear,
                    date: formatIsoToDisplay(duplicate.issueDate),
                    payer: duplicate.payerName,
                    amount: formatEuro(duplicate.amount),
                  })}
                </span>
              </p>
              <div className="flex flex-wrap gap-2">
                <Button
                  variant="secondary"
                  onClick={() => {
                    setReceiptNumber(freeNumber);
                    setIsManualNumber(false);
                    setPending(null);
                  }}
                >
                  {t('receipts.issue.duplicate.useFree', { number: freeNumber })}
                </Button>
                <Button
                  variant="danger"
                  onClick={() => {
                    const action = pending;
                    setPending(null);
                    if (action === 'download') void download(true);
                    else void send(true);
                  }}
                >
                  {t('receipts.issue.duplicate.force', { number: receiptNumber })}
                </Button>
              </div>
            </div>
          )}

          {warnings730.length > 0 && (
            <div
              id="receipt-730-warning-box"
              className="flex flex-col gap-2 rounded-card border border-border bg-warning-soft p-4 text-sm"
            >
              <p className="flex items-start gap-2 font-medium">
                <Icon icon={AlertTriangle} />
                <span>{t('receipts.issue.tax730.title')}</span>
              </p>
              <ul className="list-disc pl-6">
                {warnings730.map((w) => (
                  <li key={w.code}>{w.message}</li>
                ))}
              </ul>
              <p className="text-muted-foreground">{t('receipts.issue.tax730.note')}</p>
            </div>
          )}

          <ReceiptLinesEditor
            lineItems={lineItems}
            onChangeLine={(lineId, patch) =>
              setLineItems((prev) => prev.map((li) => (li.id === lineId ? { ...li, ...patch } : li)))
            }
            onRemoveLine={(lineId) => setLineItems((prev) => prev.filter((li) => li.id !== lineId))}
            onAddLine={(kind: QuickLineKind) =>
              setLineItems((prev) => [
                ...prev,
                quickLineItem(kind, {
                  profile,
                  member,
                  events: props.events,
                  gadgets: props.gadgets,
                  now: new Date(),
                  id: newId(`li-${kind}`),
                }),
              ])
            }
            totals={totals}
            discountType={discountType}
            discountValue={discountValue}
            discountLabel={discountLabel}
            savedDiscountLabels={savedDiscountLabels}
            onDiscountType={(kind) => {
              setDiscountType(kind);
              if (kind === 'none') setDiscountValue(0);
            }}
            onDiscountValue={setDiscountValue}
            onDiscountLabel={setDiscountLabel}
            onDiscountLabelDone={persistDiscountLabel}
            voucherApplied={voucherApplied}
            onVoucherApplied={setVoucherApplied}
            voucherBalance={member ? balance : undefined}
            onScaleVoucher={member && voucherApplied > 0 && balance >= voucherApplied ? scaleVoucher : undefined}
          />

          {editableFields.length > 0 && (
            <section aria-labelledby={`${id}-fields`} className={GROUP_CLASS}>
              <h3 id={`${id}-fields`} className="text-base font-semibold">
                {t('receipts.issue.fields')}
              </h3>
              <div className="grid gap-4 sm:grid-cols-2">
                {editableFields.map((f) => {
                  const value =
                    dynamicOverrides[f.id] ?? resolveDynamicTextPlaceholders(f.valueTemplate, placeholderCtx);
                  const set = (v: string) => setDynamicOverrides((prev) => ({ ...prev, [f.id]: v }));
                  return (
                    <Field key={f.id} label={f.label}>
                      {(c) =>
                        f.fieldType === 'editable_select' && f.options && f.options.length > 0 ? (
                          <select {...c} className={CONTROL_CLASS} value={value} onChange={(e) => set(e.target.value)}>
                            {f.options.map((opt) => (
                              <option key={opt} value={opt}>
                                {opt}
                              </option>
                            ))}
                          </select>
                        ) : (
                          <input
                            {...c}
                            type={f.fieldType === 'editable_date' ? 'date' : 'text'}
                            className={CONTROL_CLASS}
                            value={value}
                            onChange={(e) => set(e.target.value)}
                          />
                        )
                      }
                    </Field>
                  );
                })}
              </div>
            </section>
          )}

          <section className="flex flex-col gap-4">
            <Button
              id="btn-receipt-customize"
              variant="secondary"
              icon={SlidersHorizontal}
              aria-expanded={customizeOpen}
              aria-controls={`${id}-customize`}
              onClick={() => setCustomizeOpen((v) => !v)}
            >
              {t('receipts.issue.customize.toggle')}
            </Button>
            {customizeOpen && (
              <div id={`${id}-customize`}>
                <ReceiptCustomizeSection
                  config={config}
                  onChange={(update) => setConfig((c) => update(c))}
                  onLayout={changeLayout}
                  onSaveAsDefault={hasConfigChanges ? saveAsDefault : undefined}
                  hasStamp={Boolean(stampDataUrl)}
                  hasSignature={Boolean(signatureDataUrl)}
                  onOpenStampSettings={props.onOpenStampSettings}
                />
              </div>
            )}
          </section>

          <section className="flex flex-col gap-4">
            <Button
              id="btn-receipt-email-open"
              variant="secondary"
              icon={Mail}
              aria-expanded={emailOpen}
              aria-controls={`${id}-email`}
              onClick={() => (emailOpen ? setEmailOpen(false) : openEmail())}
            >
              {t('receipts.issue.email.toggle')}
            </Button>
            {emailOpen && (
              <div id={`${id}-email`} className={GROUP_CLASS}>
                <ReceiptEmailSection
                  connected={Boolean(props.googleUserEmail)}
                  onConnect={() => void googleSignIn()}
                  templateNames={Object.fromEntries(Object.entries(emailTemplates).map(([k, v]) => [k, v.name]))}
                  templateId={emailTemplateId}
                  onTemplate={fillTemplate}
                  recipient={recipient}
                  onRecipient={setRecipient}
                  subject={subject}
                  onSubject={setSubject}
                  body={body}
                  onBody={setBody}
                  attachmentName={pdfFileName}
                  error={gmailError}
                  sending={sending}
                  onSend={() => void send(false)}
                  onSaveTemplate={saveEmailTemplate}
                />
              </div>
            )}
          </section>
        </div>

        <section aria-labelledby={`${id}-preview`} className="flex min-w-0 flex-col gap-2 lg:sticky lg:top-0">
          <h3 id={`${id}-preview`} className="no-print text-base font-semibold">
            {t('receipts.issue.preview')}
          </h3>
          <div className="overflow-x-auto">
            <ReceiptDocument
              config={config}
              profile={profile}
              docType={docType}
              badgeTitle={badgeTitle}
              receiptNumber={receiptNumber}
              docDate={docDate}
              placeholderCtx={placeholderCtx}
              childName={parties.childName}
              parentName={parties.parentName}
              parentEmail={parties.parentEmail}
              parentPhone={parties.parentPhone}
              parentFiscalCode={parties.parentFiscalCode}
              address={parties.address}
              insuranceType={parties.insuranceType}
              memberCardNumber={member?.membershipCardNumber}
              selectedItems={selectedItems}
              receiptTotals={totals}
              discountLabel={discountLabel}
              customPaymentMethod={paymentMethod}
              finalNetAmount={netAmount}
              resolvedHeaderDynamic={resolvedHeaderDynamic}
              resolvedTableDynamic={resolvedTableDynamic}
              resolvedFooterDynamic={resolvedFooterDynamic}
              stampDataUrl={stampDataUrl}
              signatureDataUrl={signatureDataUrl}
              stampOverlay={stampOverlay}
              signatureOverlay={signatureOverlay}
            />
          </div>
        </section>
      </div>
    </SidePanel>
  );
}
