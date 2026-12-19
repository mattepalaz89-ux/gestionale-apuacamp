// Pacchetto D-7 — regole della finestra di emissione di ricevute, preventivi e solleciti (inventario §10.1).
// Spostate dalla vecchia ReceiptModal senza cambiare i risultati: voci iniziali, numero proposto,
// dati di chi paga e di chi partecipa, record del registro e nome del PDF.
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
  PaymentMethod,
  ReceiptLineItem,
} from '../types';
import { membershipCardPrice, membershipReceiptSubtitle } from '../utils/affiliation';
import { formatIsoToDisplay } from '../utils/dates';
import {
  extractReceiptYearFromDate,
  findExistingReceiptForContext,
  formatReceiptNumber,
  nextReceiptProgressive,
  parseProgressiveFromReceiptNumber,
} from '../utils/receipts';

export type ReceiptDocType = 'ricevuta' | 'preventivo' | 'sollecito';
export type DiscountKind = 'none' | 'fixed' | 'percent';
/** Voci rapide del pulsante «Aggiungi una voce»; «libera» è un contributo generico. */
export type QuickLineKind = 'evento' | 'doposcuola' | 'tessera' | 'gadget' | 'libera';

export interface ReceiptContext {
  member?: Member;
  booking?: EventBooking;
  transaction?: CashTransaction;
  gadgetOrder?: GadgetOrder;
  existingReceipt?: IssuedReceipt | null;
  receipts: IssuedReceipt[];
  profile: AssociationProfile;
}

export interface ReceiptDraft {
  docType: ReceiptDocType;
  docDate: string;
  receiptNumber: string;
  loadedReceiptId: string | null;
  lineItems: ReceiptLineItem[];
  paymentMethod: string;
  discountType: DiscountKind;
  discountValue: number;
  discountLabel: string;
  voucherApplied: number;
  emailTemplateId: EmailTemplateId;
}

export interface ReceiptParties {
  childName: string;
  parentName: string;
  parentEmail: string;
  parentPhone: string;
  parentFiscalCode: string;
  childFiscalCode: string;
  address: string;
  insuranceType: string;
  memberId?: string;
  birthDate?: string;
}

export function proposedReceiptNumber(
  receipts: IssuedReceipt[],
  docType: ReceiptDocType,
  year: number,
  format?: string,
): string {
  if (docType === 'preventivo') return `P-${year}`;
  if (docType === 'sollecito') return `S-${year}`;
  return formatReceiptNumber(nextReceiptProgressive(receipts, year), year, format);
}

export function findReceiptForContext(ctx: ReceiptContext): IssuedReceipt | null {
  return (
    ctx.existingReceipt ||
    findExistingReceiptForContext(ctx.receipts, {
      receiptId: ctx.transaction?.receiptId,
      transactionId: ctx.transaction?.id,
      bookingId: ctx.booking?.id,
      gadgetOrderId: ctx.gadgetOrder?.id,
    }) ||
    null
  );
}

const NO_DISCOUNT = { discountType: 'none' as DiscountKind, discountValue: 0, discountLabel: '', voucherApplied: 0 };

/** Lo stato della finestra appena aperta: le stesse scelte della vecchia finestra. */
export function initialReceiptDraft(
  ctx: ReceiptContext,
  today: string,
  makeId: (prefix: string) => string,
): ReceiptDraft {
  const { member, booking, transaction, gadgetOrder, profile } = ctx;
  const existing = findReceiptForContext(ctx);
  const docType: ReceiptDocType =
    !existing && booking && !booking.isBalancePaid && booking.balanceAmount > 0 ? 'sollecito' : 'ricevuta';
  const docDate = existing?.issueDate || transaction?.date || gadgetOrder?.date || today;
  const year = extractReceiptYearFromDate(docDate, profile.activeYear);
  const head = {
    docType,
    docDate,
    receiptNumber: existing
      ? existing.number
      : proposedReceiptNumber(ctx.receipts, docType, year, profile.receiptNumberFormat),
    loadedReceiptId: existing ? existing.id : null,
  };

  if (existing) {
    const lineItems: ReceiptLineItem[] =
      existing.lineItems && existing.lineItems.length > 0
        ? existing.lineItems.map((li) => ({ ...li }))
        : [
            {
              id: `li-rec-${existing.id}`,
              category: 'evento',
              title: existing.description,
              subtitle: `Ricevuta N° ${existing.number} del ${formatIsoToDisplay(existing.issueDate)}`,
              amount: existing.amount,
              enabled: true,
            },
          ];
    return {
      ...head,
      ...NO_DISCOUNT,
      lineItems,
      paymentMethod: existing.paymentMethod || 'Bonifico',
      emailTemplateId: 'ricevuta_evento',
    };
  }

  if (booking) {
    const reminder = docType === 'sollecito';
    return {
      ...head,
      lineItems: [
        {
          id: `li-ev-${booking.id}`,
          category: 'evento',
          title: `Iscrizione Attività / Evento: ${booking.eventName}`,
          subtitle: reminder
            ? 'Saldo quota di partecipazione attività istituzionale'
            : 'Quota di partecipazione attività istituzionale',
          amount: reminder ? booking.balanceAmount : (booking.basePrice ?? booking.totalPrice),
          enabled: true,
        },
      ],
      paymentMethod: booking.paymentMethod || 'Bonifico',
      discountType: reminder ? 'none' : booking.discountType || 'none',
      discountValue: reminder ? 0 : booking.discountValue || 0,
      discountLabel: reminder ? '' : booking.discountLabel || '',
      voucherApplied: reminder ? 0 : booking.voucherApplied || 0,
      emailTemplateId: 'ricevuta_evento',
    };
  }

  if (gadgetOrder) {
    return {
      ...head,
      ...NO_DISCOUNT,
      lineItems: [
        {
          id: `li-gd-${gadgetOrder.id}`,
          category: 'gadget',
          title: `Contributo Gadget Associativo: ${gadgetOrder.gadgetName} (${gadgetOrder.variant} x${gadgetOrder.quantity})`,
          subtitle: `Erogazione liberale / contributo per materiale associativo ${profile.name || 'ASD'}`,
          amount: gadgetOrder.totalPrice,
          enabled: true,
        },
      ],
      paymentMethod: gadgetOrder.paymentMethod || 'Bonifico',
      emailTemplateId: 'ricevuta_gadget',
    };
  }

  if (transaction) {
    const category =
      transaction.category === 'Tessere' ? 'tessera' : transaction.category === 'Gadget' ? 'gadget' : 'evento';
    return {
      ...head,
      ...NO_DISCOUNT,
      lineItems: [
        {
          id: `li-tx-${transaction.id}`,
          category,
          title: transaction.description,
          subtitle: `Movimento registrato in data ${formatIsoToDisplay(transaction.date)}`,
          amount: transaction.income ?? transaction.expense ?? 0,
          enabled: true,
        },
      ],
      paymentMethod: transaction.method || 'Bonifico',
      emailTemplateId:
        category === 'tessera' ? 'ricevuta_tessera' : category === 'gadget' ? 'ricevuta_gadget' : 'ricevuta_evento',
    };
  }

  const insurance = member?.insuranceType || 'Gold';
  return {
    ...head,
    ...NO_DISCOUNT,
    lineItems: [
      {
        id: makeId('li-card'),
        category: 'tessera',
        title: `Quota Associativa e Tesseramento ${profile.activeYear} (Copertura ${insurance})`,
        subtitle: membershipReceiptSubtitle(profile),
        amount: membershipCardPrice(profile, insurance),
        enabled: true,
      },
    ],
    paymentMethod: 'Bonifico',
    emailTemplateId: 'ricevuta_tessera',
  };
}

/** Chi partecipa e chi paga: dal socio, dall'iscrizione, dall'ordine o dalla ricevuta già emessa. */
export function receiptParties(ctx: ReceiptContext, loaded: IssuedReceipt | null): ReceiptParties {
  const { member, booking, gadgetOrder, transaction, profile } = ctx;
  return {
    childName:
      member?.childName ||
      booking?.childName ||
      gadgetOrder?.childName ||
      transaction?.relatedMemberName ||
      loaded?.participantName ||
      'Socio Tesserato',
    parentName:
      member?.parentName ||
      booking?.parentName ||
      gadgetOrder?.parentName ||
      loaded?.payerName ||
      // Pacchetto E-2: movimento di chi non è socio (es. chi compra un buono regalo).
      transaction?.relatedMemberName ||
      'Genitore / Esercente la responsabilità',
    parentEmail:
      member?.parentEmail ||
      booking?.parentEmail ||
      gadgetOrder?.parentEmail ||
      loaded?.payerEmail ||
      loaded?.sentTo ||
      '',
    parentPhone: member?.parentPhone || booking?.parentPhone || gadgetOrder?.parentPhone || '',
    parentFiscalCode: member?.parentFiscalCode || loaded?.payerFiscalCode || member?.childFiscalCode || '',
    childFiscalCode: member?.childFiscalCode || loaded?.participantFiscalCode || '',
    address: member?.childAddress || profile.address,
    insuranceType: member?.insuranceType || 'Gold',
    memberId: member?.id || booking?.memberId || gadgetOrder?.memberId || transaction?.memberId || loaded?.memberId,
    birthDate: member?.birthDate || loaded?.participantBirthDate,
  };
}

export function quickLineItem(
  kind: QuickLineKind,
  opts: {
    profile: AssociationProfile;
    member?: Member;
    events: EventItem[];
    gadgets: GadgetItem[];
    now: Date;
    id: string;
  },
): ReceiptLineItem {
  const { profile, member, events, gadgets, now, id } = opts;
  const line = (category: ReceiptLineItem['category'], title: string, subtitle: string, amount: number) => ({
    id,
    category,
    title,
    subtitle,
    amount,
    enabled: true,
  });
  if (kind === 'tessera') {
    const insurance = member?.insuranceType || 'Gold';
    return line(
      'tessera',
      `Quota Associativa e Tesseramento ${profile.activeYear} (${insurance})`,
      membershipReceiptSubtitle(profile, true),
      membershipCardPrice(profile, insurance),
    );
  }
  if (kind === 'doposcuola') {
    const month = now.toLocaleDateString('it-IT', { month: 'long', year: 'numeric' });
    return line(
      'doposcuola',
      `Quota Mensile Doposcuola / Selva (${month})`,
      'Contributo mensile attività educativa e ricreativa in natura',
      80,
    );
  }
  if (kind === 'evento') {
    const first = events[0];
    return line(
      'evento',
      first ? `Iscrizione Evento: ${first.name}` : 'Quota Partecipazione Evento / Uscita',
      'Attività istituzionale outdoor / campo avventura',
      first ? first.memberPrice : 45,
    );
  }
  if (kind === 'gadget') {
    const first = gadgets[0];
    return line(
      'gadget',
      first ? `Gadget Associativo: ${first.name}` : 'Contributo Gadget Associativo',
      'Materiale associativo / abbigliamento',
      first ? first.unitPrice : 15,
    );
  }
  return line('evento', 'Contributo Attività Istituzionale', '', 25);
}

export function emailTemplateForItems(items: ReceiptLineItem[]): EmailTemplateId {
  const on = items.filter((i) => i.enabled);
  if (on.some((i) => i.category === 'doposcuola')) return 'ricevuta_doposcuola';
  if (on.some((i) => i.category === 'evento')) return 'ricevuta_evento';
  if (on.some((i) => i.category === 'gadget')) return 'ricevuta_gadget';
  return 'ricevuta_tessera';
}

export function normalizeReceiptPaymentMethod(raw: string): PaymentMethod {
  const lower = (raw || '').trim().toLowerCase();
  if (lower.includes('contant') || lower === 'cash') return 'Contanti';
  if (lower.includes('paypal')) return 'Paypal';
  if (lower.includes('pos')) return 'POS';
  if (lower.includes('bancomat') || lower.includes('carta') || lower.includes('card')) return 'Bancomat';
  if (lower.includes('online')) return 'Pagam Online';
  return 'Bonifico';
}

export interface IssuedReceiptInput {
  receiptId: string;
  receiptNumber: string;
  docYear: number;
  docDate: string;
  isManualNumber: boolean;
  loaded: IssuedReceipt | null;
  receipts: IssuedReceipt[];
  parties: ReceiptParties;
  recipientEmail: string;
  forTaxDeduction: boolean;
  amount: number;
  paymentMethod: string;
  description: string;
  lineItems: ReceiptLineItem[];
  context: ReceiptContext;
  nowIso: string;
}

/** Il record del registro: nuova ricevuta o ristampa di quella già emessa (stesso id, PDF e stato). */
export function buildIssuedReceipt(input: IssuedReceiptInput): IssuedReceipt {
  const { loaded, parties, context } = input;
  const nextProg = nextReceiptProgressive(input.receipts, input.docYear);
  let progressive = loaded?.progressive ?? nextProg;
  if (!loaded && input.isManualNumber) {
    progressive = parseProgressiveFromReceiptNumber(input.receiptNumber, input.docYear, nextProg);
  }
  const email = (input.recipientEmail || parties.parentEmail || '').trim() || undefined;
  return {
    id: input.receiptId,
    number: input.receiptNumber.trim(),
    progressive,
    manualNumber: input.isManualNumber || loaded?.manualNumber,
    year: input.docYear,
    issueDate: input.docDate,
    memberId: parties.memberId,
    participantName: parties.childName,
    participantFiscalCode: parties.childFiscalCode || undefined,
    participantBirthDate: parties.birthDate,
    payerName: parties.parentName,
    payerFiscalCode: parties.parentFiscalCode || undefined,
    payerEmail: email,
    sentTo: email || loaded?.sentTo,
    sentAt: loaded?.sentAt,
    forTaxDeduction: input.forTaxDeduction,
    amount: input.amount,
    paymentMethod: normalizeReceiptPaymentMethod(input.paymentMethod),
    description: input.description,
    lineItems: input.lineItems.map((li) => ({ ...li })),
    transactionId: context.transaction?.id || loaded?.transactionId,
    bookingId: context.booking?.id || loaded?.bookingId,
    gadgetOrderId: context.gadgetOrder?.id || loaded?.gadgetOrderId,
    driveFileId: loaded?.driveFileId,
    driveUrl: loaded?.driveUrl,
    status: loaded?.status === 'annullata' ? 'annullata' : 'emessa',
    cancelledAt: loaded?.cancelledAt,
    cancelReason: loaded?.cancelReason,
    createdAt: loaded?.createdAt || input.nowIso,
  };
}

export function receiptPdfFileName(title: string, childName: string, docDate: string): string {
  return `${title.replace(/\s+/g, '_')}_${childName.replace(/[^a-zA-Z0-9_-]/g, '_')}_${docDate}.pdf`;
}
