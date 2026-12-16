// Regole di Impostazioni › Importa ed esporta (pacchetto D-6, IMP-10…IMP-13, IMP-15).
import type { MessageKey } from '../i18n';
import type { AppState } from '../utils/storage';
import { extractGoogleSpreadsheetId } from '../utils/sanitize';

export type ExcelTemplateType = 'soci' | 'cassa' | 'eventi' | 'gadget';
export type ImportTarget = 'soci' | 'cassa';

export const EXCEL_TEMPLATES: readonly { type: ExcelTemplateType; titleKey: MessageKey; descKey: MessageKey }[] = [
  {
    type: 'soci',
    titleKey: 'settings.importExport.templates.soci',
    descKey: 'settings.importExport.templates.sociDesc',
  },
  {
    type: 'cassa',
    titleKey: 'settings.importExport.templates.cassa',
    descKey: 'settings.importExport.templates.cassaDesc',
  },
  {
    type: 'eventi',
    titleKey: 'settings.importExport.templates.eventi',
    descKey: 'settings.importExport.templates.eventiDesc',
  },
  {
    type: 'gadget',
    titleKey: 'settings.importExport.templates.gadget',
    descKey: 'settings.importExport.templates.gadgetDesc',
  },
];

/** La scheda del foglio da leggere: quella che sembra contenere soci o movimenti, altrimenti la prima. */
export function pickImportTab(sheets: readonly string[], target: ImportTarget): string {
  const first = sheets[0] || 'Sheet1';
  if (sheets.length < 2) return first;
  const match = sheets.find((s) => {
    const l = s.toLowerCase();
    if (target === 'soci') return l.includes('soci') || l.includes('anagrafica') || l.includes('tesser');
    return (
      !l.includes('riepilogo') &&
      (l.includes('libro_cassa') ||
        l.includes('libro cassa') ||
        l.includes('flusso') ||
        l.includes('cassa') ||
        l.includes('movimenti'))
    );
  });
  return match ?? first;
}

/** Il foglio da importare: il link incollato vince; un testo che non è un foglio Google è un errore. */
export function resolveSheetId(pasted: string, selected: string): { id: string } | { error: MessageKey } {
  if (pasted.trim()) {
    const id = extractGoogleSpreadsheetId(pasted);
    return id ? { id } : { error: 'settings.importExport.sheet.invalidLink' };
  }
  return selected ? { id: selected } : { error: 'settings.importExport.sheet.required' };
}

const slug = (name: string): string =>
  name
    .trim()
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '') || 'ASD';

export function spreadsheetTitle(name: string, year: number, today: string): string {
  return `Gestionale_${slug(name || 'ASD')}_${year}_${today}`;
}

type Cell = string | number | boolean;
const yesNo = (v: unknown): string => (v ? 'SI' : 'NO');

/** Le quattro schede del foglio Google con tutti i dati (stesse colonne di prima). */
export function buildSpreadsheetTabs(state: AppState): { sheetTitle: string; rows: Cell[][] }[] {
  const soci: Cell[][] = [
    [
      'Nome Bimbo/a',
      'Data Nascita',
      'Luogo Nascita',
      'Gruppo',
      'CF Bimbo',
      'Residenza',
      'Genitore',
      'CF Genitore',
      'Telefono',
      'Email',
      'Num Tessera',
      'Pagata',
      'Scadenza',
      'Assicurazione',
      'Consenso Foto',
      'Allergie',
      'Note / Condizioni',
      'Email Conferma Inviata',
    ],
    ...state.members.map((m) => [
      m.childName,
      m.birthDate,
      m.birthPlace,
      m.group,
      m.childFiscalCode,
      m.childAddress,
      m.parentName,
      m.parentFiscalCode,
      m.parentPhone,
      m.parentEmail,
      m.membershipCardNumber,
      yesNo(m.isPaid),
      m.expiryDate,
      m.insuranceType,
      yesNo(m.photoConsent),
      m.allergies,
      m.notesConditions,
      yesNo(m.confirmationEmailSent !== false),
    ]),
  ];
  const cassa: Cell[][] = [
    ['Data', 'Categoria', 'Entrata (€)', 'Uscita (€)', 'Canale', 'Dettagli / Causale'],
    ...state.transactions.map((t) => [t.date, t.category, t.income ?? '', t.expense ?? '', t.method, t.description]),
  ];
  const eventi: Cell[][] = [
    [
      'Evento',
      'Bimbo/a',
      'Genitore',
      'Email',
      'Confermato',
      'Caparra (€)',
      'Caparra Pagata',
      'Saldo (€)',
      'Saldo Pagato',
      'Canale',
      'Email Inviata',
    ],
    ...state.bookings.map((b) => [
      b.eventName,
      b.childName,
      b.parentName,
      b.parentEmail || '',
      yesNo(b.confirmed),
      b.depositAmount,
      yesNo(b.isDepositPaid),
      b.balanceAmount,
      yesNo(b.isBalancePaid),
      b.paymentMethod,
      yesNo(b.confirmationEmailSent),
    ]),
  ];
  const gadget: Cell[][] = [
    [
      'Data',
      'Bimbo/a',
      'Genitore',
      'Articolo',
      'Taglia / Variante',
      'Quantità',
      'Totale (€)',
      'Pagato',
      'Consegnato',
      'Email Inviata',
    ],
    ...state.gadgetOrders.map((g) => [
      g.date,
      g.childName,
      g.parentName,
      g.gadgetName,
      g.variant,
      g.quantity,
      g.totalPrice,
      yesNo(g.isPaid),
      yesNo(g.isDelivered),
      yesNo(g.confirmationEmailSent),
    ]),
  ];
  return [
    { sheetTitle: 'Anagrafica_Soci', rows: soci },
    { sheetTitle: 'Flusso_Cassa', rows: cassa },
    { sheetTitle: 'Iscritti_Eventi', rows: eventi },
    { sheetTitle: 'Ordini_Gadget', rows: gadget },
  ];
}
