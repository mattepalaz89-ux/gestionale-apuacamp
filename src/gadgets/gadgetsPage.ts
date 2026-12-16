// Regole della pagina Gadget e ordini (redesign 2b-12). Stessi dati e stesse regole di GadgetsView:
// filtri, totali, nuovo ordine (con l'entrata in Cassa), importazione da Excel, «Annulla» dopo l'eliminazione.
import type { AppState, AssociationProfile, GadgetItem, GadgetOrder, Member, PaymentMethod } from '../types';
import type { MessageKey } from '../i18n';
import { parseAmount } from '../staff/staffPage';
import { normalizePaymentMethod } from '../utils/csvExcelImporter';
import { parseToIsoDate } from '../utils/dates';
import { generateReceiptEmailLink } from '../utils/export';

export type OrderFilter = 'ALL' | 'EMAIL_PENDING' | 'UNPAID' | 'UNDELIVERED';
export const ORDER_FILTERS: readonly OrderFilter[] = ['ALL', 'EMAIL_PENDING', 'UNPAID', 'UNDELIVERED'];
/** Canali del pagamento proposti nel modulo (come prima). */
export const ORDER_PAYMENT_METHODS: readonly PaymentMethod[] = ['Bonifico', 'Contanti', 'POS'];

export function filterOrders(orders: GadgetOrder[], filter: OrderFilter, query: string): GadgetOrder[] {
  const q = query.trim().toLowerCase();
  return orders.filter((o) => {
    if (filter === 'UNPAID' && o.isPaid) return false;
    if (filter === 'UNDELIVERED' && o.isDelivered) return false;
    if (filter === 'EMAIL_PENDING' && o.confirmationEmailSent) return false;
    if (!q) return true;
    return [o.childName, o.parentName, o.gadgetName, o.variant].some((s) => (s || '').toLowerCase().includes(q));
  });
}

export function orderTotals(orders: GadgetOrder[]): {
  count: number;
  toDeliver: number;
  collected: number;
  pending: number;
  emailPending: number;
  unpaid: number;
} {
  const sum = (list: GadgetOrder[]) => list.reduce((acc, o) => acc + (o.totalPrice || 0), 0);
  const paid = orders.filter((o) => o.isPaid);
  const unpaid = orders.filter((o) => !o.isPaid);
  return {
    count: orders.length,
    toDeliver: orders.filter((o) => !o.isDelivered).length,
    collected: sum(paid),
    pending: sum(unpaid),
    emailPending: orders.filter((o) => !o.confirmationEmailSent).length,
    unpaid: unpaid.length,
  };
}

export interface OrderForm {
  memberId: string;
  childName: string;
  parentName: string;
  parentEmail: string;
  parentPhone: string;
  gadgetId: string;
  variant: string;
  quantity: string;
  unitPrice: string;
  isPaid: boolean;
  isDelivered: boolean;
  paymentMethod: PaymentMethod;
  registerInCash: boolean;
  /** Data del movimento in Cassa (e dell'ordine) quando si registra l'entrata. */
  cashDate: string;
  notes: string;
}

export type OrderFormErrors = Partial<
  Record<'childName' | 'gadgetId' | 'quantity' | 'unitPrice' | 'cashDate', MessageKey>
>;

export function emptyOrderForm(gadgets: GadgetItem[], today: string): OrderForm {
  const first = gadgets[0];
  return {
    memberId: '',
    childName: '',
    parentName: '',
    parentEmail: '',
    parentPhone: '',
    gadgetId: first?.id ?? '',
    variant: '',
    quantity: '1',
    unitPrice: first ? String(first.unitPrice) : '',
    isPaid: false,
    isDelivered: false,
    paymentMethod: 'Bonifico',
    registerInCash: true,
    cashDate: today,
    notes: '',
  };
}

/** Scegliendo un socio si copiano i suoi recapiti; togliendolo restano quelli scritti. */
export function orderFormForMember(f: OrderForm, m: Member | undefined): OrderForm {
  if (!m) return { ...f, memberId: '' };
  return {
    ...f,
    memberId: m.id,
    childName: m.childName,
    parentName: m.parentName || '',
    parentEmail: m.parentEmail || '',
    parentPhone: m.parentPhone || '',
  };
}

export function orderFormForGadget(f: OrderForm, g: GadgetItem | undefined): OrderForm {
  return g ? { ...f, gadgetId: g.id, unitPrice: String(g.unitPrice) } : f;
}

const quantityOf = (s: string): number => {
  const n = Number(s.trim());
  return Number.isInteger(n) && n >= 1 ? n : NaN;
};

export function validateOrderForm(f: OrderForm, gadgets: GadgetItem[]): OrderFormErrors {
  const e: OrderFormErrors = {};
  if (!f.childName.trim()) e.childName = 'gadgets.order.nameError';
  if (!gadgets.some((g) => g.id === f.gadgetId)) e.gadgetId = 'gadgets.order.gadgetError';
  if (Number.isNaN(quantityOf(f.quantity))) e.quantity = 'gadgets.order.quantityError';
  const price = parseAmount(f.unitPrice);
  if (!Number.isFinite(price) || price < 0) e.unitPrice = 'gadgets.order.priceError';
  if (f.isPaid && f.registerInCash && !f.cashDate) e.cashDate = 'gadgets.order.dateError';
  return e;
}

/** L'ordine come lo salvava GadgetsView; va in Cassa solo se pagato e con la casella spuntata. */
export function orderFromForm(
  f: OrderForm,
  gadgets: GadgetItem[],
  today: string,
): { order: Omit<GadgetOrder, 'id'>; registerInCash: boolean } {
  const g = gadgets.find((x) => x.id === f.gadgetId);
  const quantity = quantityOf(f.quantity) || 1;
  const unitPrice = parseAmount(f.unitPrice) || 0;
  const registerInCash = f.isPaid && f.registerInCash;
  const order: Omit<GadgetOrder, 'id'> = {
    date: registerInCash && f.cashDate ? f.cashDate : today,
    childName: f.childName.trim(),
    parentName: f.parentName.trim(),
    parentEmail: f.parentEmail.trim(),
    parentPhone: f.parentPhone.trim(),
    gadgetId: f.gadgetId,
    gadgetName: g ? g.name : 'Gadget Associativo',
    variant: f.variant.trim() || 'Standard',
    quantity,
    unitPrice,
    totalPrice: Math.round(quantity * unitPrice * 100) / 100,
    isPaid: f.isPaid,
    isDelivered: f.isDelivered,
    paymentMethod: f.paymentMethod,
    confirmationEmailSent: false,
    notes: f.notes.trim(),
  };
  if (f.memberId) order.memberId = f.memberId;
  return { order, registerInCash };
}

/** Casella della riga: pagato, consegnato o email inviata (che ricorda quando). */
export function toggleOrder(
  o: GadgetOrder,
  key: 'isPaid' | 'isDelivered' | 'confirmationEmailSent',
  nowIso: string,
): GadgetOrder {
  if (key !== 'confirmationEmailSent') return { ...o, [key]: !o[key] };
  return o.confirmationEmailSent
    ? { ...o, confirmationEmailSent: false, confirmationEmailSentAt: undefined }
    : { ...o, confirmationEmailSent: true, confirmationEmailSentAt: nowIso };
}

export function markEmailSent(o: GadgetOrder, nowIso: string): GadgetOrder {
  return { ...o, confirmationEmailSent: true, confirmationEmailSentAt: nowIso };
}

/** Email precompilata (conferma o ricevuta) come prima. */
export function orderEmailLink(o: GadgetOrder, profile: AssociationProfile): string {
  return generateReceiptEmailLink({
    toEmail: o.parentEmail,
    parentName: o.parentName || o.childName,
    childName: o.childName,
    activityName: `Prenotazione Gadget: ${o.gadgetName} (${o.variant} x${o.quantity})`,
    amount: o.totalPrice,
    type: o.isPaid ? 'ricevuta' : 'preventivo',
    association: profile,
  });
}

export interface OrderLinks {
  transactionIds: string[];
  receiptIds: string[];
}

/** Movimenti e ricevute collegati all'ordine, da ricollegare con «Annulla». */
export function linkedToOrder(state: AppState, orderId: string): OrderLinks {
  return {
    transactionIds: state.transactions.filter((t) => t.gadgetOrderId === orderId).map((t) => t.id),
    receiptIds: (state.receipts || []).filter((r) => r.gadgetOrderId === orderId).map((r) => r.id),
  };
}

/** «Annulla» dopo l'eliminazione: l'ordine torna al suo posto e ritrova solo i collegamenti che aveva. */
export function restoreGadgetOrder(state: AppState, order: GadgetOrder, index: number, links: OrderLinks): AppState {
  if (state.gadgetOrders.some((o) => o.id === order.id)) return state;
  const at = Math.max(0, Math.min(index, state.gadgetOrders.length));
  const tx = new Set(links.transactionIds);
  const rc = new Set(links.receiptIds);
  return {
    ...state,
    gadgetOrders: [...state.gadgetOrders.slice(0, at), order, ...state.gadgetOrders.slice(at)],
    transactions: state.transactions.map((t) =>
      tx.has(t.id) && !t.gadgetOrderId ? { ...t, gadgetOrderId: order.id } : t,
    ),
    receipts: (state.receipts || []).map((r) =>
      rc.has(r.id) && !r.gadgetOrderId ? { ...r, gadgetOrderId: order.id } : r,
    ),
  };
}

/**
 * Righe di un file Excel/CSV (prima riga = intestazione) → ordini, come l'importazione di prima:
 * Data, Nome, Genitore, Email, Telefono, Articolo, Variante, Quantità, Prezzo, Pagato, Consegnato, Metodo, Note.
 */
export function ordersFromRows(
  rows: string[][],
  gadgets: GadgetItem[],
  activeYear: number,
  makeId: () => string,
  today: string,
): GadgetOrder[] {
  const out: GadgetOrder[] = [];
  for (const r of rows.slice(1)) {
    const cell = (i: number) => (r[i] ?? '').trim();
    const childName = (r[1] || r[0] || '').trim();
    if (!childName || childName.toLowerCase().includes('esempio')) continue;
    const quantity = parseInt(cell(7) || '1', 10) || 1;
    const unitPrice = parseFloat((cell(8) || '15').replace(',', '.')) || 15;
    const flag = (i: number) => ['SI', 'TRUE'].includes(cell(i).toUpperCase());
    out.push({
      id: makeId(),
      date: parseToIsoDate(cell(0), activeYear) || today,
      childName,
      parentName: cell(2),
      parentEmail: cell(3),
      parentPhone: cell(4),
      gadgetId: gadgets[0]?.id || 'gd-01',
      gadgetName: cell(5) || 'Maglietta Associativa',
      variant: cell(6) || 'Standard',
      quantity,
      unitPrice,
      totalPrice: quantity * unitPrice,
      isPaid: flag(9),
      isDelivered: flag(10),
      paymentMethod: normalizePaymentMethod(cell(11) || 'Bonifico'),
      confirmationEmailSent: false,
      notes: cell(12),
    });
  }
  return out;
}
