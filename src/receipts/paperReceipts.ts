// Ricevute emesse su carta (pacchetto E-1): si registrano nel registro con la stessa numerazione,
// scrivendo i numeri (es. «1-30, 35») o caricando un Excel. Solo il numero è obbligatorio: data,
// a chi, importo e causale si aggiungono se si sanno (anche dopo, con «Completa i dati»).
import type { CashTransaction, IssuedReceipt, PaymentMethod } from '../types';
import { parseToIsoDate } from '../utils/dates';
import { formatReceiptNumber, parseProgressiveFromReceiptNumber } from '../utils/receipts';
import { readAmount } from '../events/reportForms';

/** Quante ricevute si registrano al massimo in una volta. */
export const PAPER_MAX_AT_ONCE = 500;

export const PAYMENT_METHODS: readonly PaymentMethod[] = [
  'Contanti',
  'Bonifico',
  'POS',
  'Bancomat',
  'Paypal',
  'Pagam Online',
];

export interface PaperReceiptEntry {
  progressive: number;
  year: number;
  /** YYYY-MM-DD, oppure '' se non si sa. */
  issueDate: string;
  payerName: string;
  payerFiscalCode: string;
  description: string;
  /** 0 = non indicato. */
  amount: number;
  paymentMethod: PaymentMethod;
}

export type ParseNumbersError = 'empty' | 'invalid' | 'tooMany';

/** «1-30, 35» → [1, …, 30, 35]: numeri progressivi senza doppioni, in ordine. */
export function parseReceiptNumbers(text: string): { numbers: number[]; error?: ParseNumbersError } {
  const tokens = text
    .replace(/\s*[-–]\s*/g, '-')
    .split(/[\s,;]+/)
    .filter(Boolean);
  if (tokens.length === 0) return { numbers: [], error: 'empty' };
  const found = new Set<number>();
  for (const token of tokens) {
    const m = /^(\d+)(?:-(\d+))?$/.exec(token);
    if (!m) return { numbers: [], error: 'invalid' };
    const from = Number(m[1]);
    const to = m[2] === undefined ? from : Number(m[2]);
    if (from < 1 || to < from) return { numbers: [], error: 'invalid' };
    if (to - from + 1 > PAPER_MAX_AT_ONCE) return { numbers: [], error: 'tooMany' };
    for (let n = from; n <= to; n++) found.add(n);
    if (found.size > PAPER_MAX_AT_ONCE) return { numbers: [], error: 'tooMany' };
  }
  return { numbers: [...found].sort((a, b) => a - b) };
}

/** I numeri già nel registro (emessi o annullati) nello stesso anno. */
export function paperNumberConflicts(
  entries: readonly Pick<PaperReceiptEntry, 'progressive' | 'year'>[],
  receipts: readonly IssuedReceipt[],
): { progressive: number; year: number }[] {
  const used = new Set(receipts.map((r) => `${r.year}:${r.progressive}`));
  return entries
    .filter((e) => used.has(`${e.year}:${e.progressive}`))
    .map((e) => ({ progressive: e.progressive, year: e.year }));
}

const accountFor = (method: PaymentMethod) => (method === 'Paypal' ? 'paypal' : undefined);

/**
 * Le ricevute da aggiungere al registro e, se richiesto, le entrate in Cassa collegate (solo per le
 * ricevute con importo e data: `withoutCash` dice quante ne sono rimaste senza).
 */
export function buildPaperReceipts(
  entries: readonly PaperReceiptEntry[],
  options: { numberFormat?: string; addToCash: boolean; makeId(prefix: string): string; now: string },
): { receipts: IssuedReceipt[]; transactions: CashTransaction[]; withoutCash: number } {
  const receipts: IssuedReceipt[] = [];
  const transactions: CashTransaction[] = [];
  let withoutCash = 0;
  for (const e of entries) {
    const number = formatReceiptNumber(e.progressive, e.year, options.numberFormat);
    const receipt: IssuedReceipt = {
      id: options.makeId('rc'),
      year: e.year,
      progressive: e.progressive,
      number,
      manualNumber: true,
      paper: true,
      issueDate: e.issueDate,
      status: 'emessa',
      createdAt: options.now,
      payerName: e.payerName.trim(),
      payerFiscalCode: e.payerFiscalCode.trim() || undefined,
      description: e.description.trim(),
      amount: e.amount,
      paymentMethod: e.paymentMethod,
    };
    if (options.addToCash) {
      if (e.amount > 0 && e.issueDate) {
        const tx: CashTransaction = {
          id: options.makeId('tx'),
          date: e.issueDate,
          category: 'Altro',
          income: e.amount,
          expense: null,
          method: e.paymentMethod,
          accountId: accountFor(e.paymentMethod),
          description: [`Ricevuta N° ${number}`, receipt.description, receipt.payerName].filter(Boolean).join(' – '),
          relatedMemberName: receipt.payerName || undefined,
          receiptId: receipt.id,
        };
        receipt.transactionId = tx.id;
        transactions.push(tx);
      } else {
        withoutCash++;
      }
    }
    receipts.push(receipt);
  }
  return { receipts, transactions, withoutCash };
}

// --- Excel ---

export const PAPER_TEMPLATE_HEADERS = [
  'Numero',
  'Data',
  'Ricevuto da',
  'Codice fiscale',
  'Causale',
  'Importo',
  'Metodo',
] as const;

type Column = 'number' | 'date' | 'payer' | 'fiscalCode' | 'description' | 'amount' | 'method';

function columnOf(header: string): Column | null {
  const h = header.trim().toLowerCase();
  if (/^(n|n°|n\.|nr\.?|num\.?|numero)( (ricevuta|ric\.?))?$/.test(h) || h.startsWith('numero')) return 'number';
  if (h.startsWith('data')) return 'date';
  if (/codice fiscale|^c\.?f\.?$/.test(h)) return 'fiscalCode';
  if (/ricevuto|nome|pagante|a chi|cliente|intestat|cognome/.test(h)) return 'payer';
  if (/causale|descrizione|motivo/.test(h)) return 'description';
  if (/importo|totale|euro|€/.test(h)) return 'amount';
  if (/metodo|pagamento|modalit/.test(h)) return 'method';
  return null;
}

export type PaperRowError = 'number' | 'used' | 'repeated' | 'date' | 'amount' | 'method';

export interface PaperRowsResult {
  /** `row` è il numero della riga nel foglio (la prima è 1). */
  entries: { row: number; entry: PaperReceiptEntry }[];
  errors: { row: number; reason: PaperRowError }[];
  /** Nessuna riga con la colonna del numero. */
  noHeader?: boolean;
}

function yearIn(text: string): number | undefined {
  const y = (text.match(/\d{4}/g) || []).map(Number).find((n) => n >= 1900 && n <= 2100);
  return y;
}

function methodOf(text: string): PaymentMethod | null | undefined {
  const s = text.trim().toLowerCase();
  if (!s) return undefined;
  return PAYMENT_METHODS.find((m) => m.toLowerCase() === s) ?? null;
}

/** Righe di un foglio (già in testo) → ricevute da registrare, con i problemi riga per riga. */
export function paperEntriesFromRows(
  rows: readonly (readonly string[])[],
  context: { defaultYear: number; receipts: readonly IssuedReceipt[] },
): PaperRowsResult {
  const headerIndex = rows.slice(0, 20).findIndex((r) => r.some((cell) => columnOf(cell) === 'number'));
  if (headerIndex < 0) return { entries: [], errors: [], noHeader: true };
  const columns = new Map<Column, number>();
  rows[headerIndex].forEach((cell, i) => {
    const c = columnOf(cell);
    if (c && !columns.has(c)) columns.set(c, i);
  });
  const cell = (r: readonly string[], c: Column) => {
    const i = columns.get(c);
    return i === undefined ? '' : String(r[i] ?? '').trim();
  };

  const used = new Set(context.receipts.map((r) => `${r.year}:${r.progressive}`));
  const seen = new Set<string>();
  const result: PaperRowsResult = { entries: [], errors: [] };
  rows.slice(headerIndex + 1).forEach((r, offset) => {
    const row = headerIndex + offset + 2;
    if (r.every((v) => !String(v ?? '').trim())) return;
    const fail = (reason: PaperRowError) => result.errors.push({ row, reason });

    const rawDate = cell(r, 'date');
    const issueDate = rawDate ? parseToIsoDate(rawDate) : '';
    if (issueDate === null) return fail('date');
    const rawNumber = cell(r, 'number');
    const year = (issueDate && Number(issueDate.slice(0, 4))) || yearIn(rawNumber) || context.defaultYear;
    const progressive = parseProgressiveFromReceiptNumber(rawNumber, year, NaN);
    if (!Number.isFinite(progressive)) return fail('number');
    const rawAmount = cell(r, 'amount');
    const amount = rawAmount ? readAmount(rawAmount) : 0;
    if (Number.isNaN(amount) || amount < 0) return fail('amount');
    const method = methodOf(cell(r, 'method'));
    if (method === null) return fail('method');

    const key = `${year}:${progressive}`;
    if (used.has(key)) return fail('used');
    if (seen.has(key)) return fail('repeated');
    seen.add(key);
    result.entries.push({
      row,
      entry: {
        progressive,
        year,
        issueDate,
        payerName: cell(r, 'payer'),
        payerFiscalCode: cell(r, 'fiscalCode').toUpperCase(),
        description: cell(r, 'description'),
        amount,
        paymentMethod: method ?? 'Contanti',
      },
    });
  });
  return result;
}

/** Scarica un Excel vuoto con le colonne giuste e un foglio di istruzioni. */
export async function downloadPaperReceiptsTemplate(): Promise<void> {
  const XLSX = await import('xlsx');
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([[...PAPER_TEMPLATE_HEADERS]]), 'Ricevute');
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.aoa_to_sheet([
      ['Come compilare'],
      ['Una riga per ricevuta. Solo «Numero» è obbligatorio: le altre colonne si possono lasciare vuote.'],
      ['Numero: il numero scritto sul blocchetto (es. 12 oppure 12/2027).'],
      ['Data: es. 15/05/2027. Se manca, la ricevuta va nell’anno scelto nel gestionale.'],
      ['Importo: es. 25 oppure 25,50.'],
      [`Metodo: ${PAYMENT_METHODS.join(', ')}. Se vuoto: Contanti.`],
    ]),
    'Istruzioni',
  );
  XLSX.writeFile(wb, 'Modello_ricevute_cartacee.xlsx');
}
