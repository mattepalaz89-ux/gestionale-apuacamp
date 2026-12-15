// Pagina Associazione › Bandi (redesign 2b-11): regole pure di elenco, scheda, modulo e documenti.
// Le regole di prima (GrantsView) restano uguali: stessi dati salvati, stessi valori proposti
// (31/05, 15/12, 5000 €), stesse soglie di urgenza (domanda entro 14 giorni, rendiconto entro 20).
// In più l'«Annulla» dopo l'eliminazione di un bando o di un documento.
import type { AppState, GrantDocument, GrantItem, GrantStatus } from '../types';
import { t, type MessageKey } from '../i18n';
import { formatIsoToDisplay, nextOccurrenceIso } from '../utils/dates';
import { diffDays, parseAnyDate } from '../utils/notifications';
import { parseAmount } from '../staff/staffPage';

export const GRANT_STATUSES: readonly GrantStatus[] = [
  'in_valutazione',
  'in_preparazione',
  'presentato',
  'approvato_finanziato',
  'in_rendicontazione',
  'chiuso_rendicontato',
  'non_ammesso',
];
export const GRANT_DOC_CATEGORIES: readonly GrantDocument['category'][] = [
  'bando_avviso',
  'domanda_progetto',
  'allegato_tecnico',
  'rendicontazione_fatture',
  'altro',
];

const CLOSED: readonly GrantStatus[] = ['chiuso_rendicontato', 'non_ammesso'];
export const SUBMISSION_URGENT_DAYS = 14;
export const REPORTING_URGENT_DAYS = 20;

export function filterGrants(grants: GrantItem[], status: 'ALL' | GrantStatus): GrantItem[] {
  return status === 'ALL' ? grants : grants.filter((g) => g.status === status);
}

export function grantTotals(grants: GrantItem[]): {
  count: number;
  active: number;
  requested: number;
  approved: number;
  documents: number;
} {
  return {
    count: grants.length,
    active: grants.filter((g) => !CLOSED.includes(g.status)).length,
    requested: grants.reduce((s, g) => s + (g.requestedAmount || 0), 0),
    approved: grants.reduce((s, g) => s + (g.approvedAmount || 0), 0),
    documents: grants.reduce((s, g) => s + (g.documents?.length || 0), 0),
  };
}

export interface DeadlineInfo {
  days: number;
  urgent: boolean;
}

function info(raw: string, limit: number, now: Date): DeadlineInfo | null {
  const d = parseAnyDate(raw);
  if (!d) return null;
  const days = diffDays(d, now);
  return { days, urgent: days >= 0 && days <= limit };
}

export function deadlineInfo(
  g: GrantItem,
  now: Date,
): { submission: DeadlineInfo | null; reporting: DeadlineInfo | null } {
  return {
    submission: info(g.submissionDeadline, SUBMISSION_URGENT_DAYS, now),
    reporting: info(g.reportingDeadline, REPORTING_URGENT_DAYS, now),
  };
}

export interface GrantForm {
  title: string;
  promoter: string;
  submissionDeadline: string;
  reportingDeadline: string;
  status: GrantStatus;
  requestedAmount: string;
  approvedAmount: string;
  portalUrl: string;
  keyCharacteristics: string;
  usefulContacts: string;
  notes: string;
}
export type GrantFormErrors = Partial<Record<'title' | 'requestedAmount' | 'approvedAmount', MessageKey>>;

export function emptyGrantForm(now: Date): GrantForm {
  return {
    title: '',
    promoter: '',
    submissionDeadline: nextOccurrenceIso(5, 31, now),
    reportingDeadline: nextOccurrenceIso(12, 15, now),
    status: 'in_preparazione',
    requestedAmount: '5000',
    approvedAmount: '0',
    portalUrl: '',
    keyCharacteristics: '',
    usefulContacts: '',
    notes: '',
  };
}

export function grantFormFor(g: GrantItem): GrantForm {
  return {
    title: g.title,
    promoter: g.promoter,
    submissionDeadline: g.submissionDeadline,
    reportingDeadline: g.reportingDeadline,
    status: g.status,
    requestedAmount: String(g.requestedAmount || 0),
    approvedAmount: String(g.approvedAmount || 0),
    portalUrl: g.portalUrl || '',
    keyCharacteristics: g.keyCharacteristics || '',
    usefulContacts: g.usefulContacts || '',
    notes: g.notes || '',
  };
}

/** Importo vuoto = 0; altrimenti un numero ≥ 0 (anche con la virgola). */
const amountOf = (s: string): number => (s.trim() === '' ? 0 : parseAmount(s));
const badAmount = (s: string) => {
  const n = amountOf(s);
  return !Number.isFinite(n) || n < 0;
};

export function validateGrantForm(f: GrantForm): GrantFormErrors {
  const e: GrantFormErrors = {};
  if (!f.title.trim()) e.title = 'grants.form.titleError';
  if (badAmount(f.requestedAmount)) e.requestedAmount = 'grants.form.amountError';
  if (badAmount(f.approvedAmount)) e.approvedAmount = 'grants.form.amountError';
  return e;
}

export function grantFromForm(f: GrantForm): Omit<GrantItem, 'id'>;
export function grantFromForm(f: GrantForm, existing: GrantItem): GrantItem;
export function grantFromForm(f: GrantForm, existing?: GrantItem): Omit<GrantItem, 'id'> | GrantItem {
  return {
    ...existing,
    title: f.title.trim(),
    promoter: f.promoter.trim(),
    submissionDeadline: f.submissionDeadline,
    reportingDeadline: f.reportingDeadline,
    status: f.status,
    requestedAmount: amountOf(f.requestedAmount) || 0,
    approvedAmount: amountOf(f.approvedAmount) || 0,
    keyCharacteristics: f.keyCharacteristics.trim(),
    usefulContacts: f.usefulContacts.trim(),
    portalUrl: f.portalUrl.trim(),
    notes: f.notes.trim(),
    documents: existing?.documents ?? [],
  };
}

/** «Annulla» dopo l'eliminazione: il bando torna al suo posto, con i suoi documenti (una volta sola). */
export function restoreGrant(state: AppState, grant: GrantItem, index: number): AppState {
  if (state.grants.some((g) => g.id === grant.id)) return state;
  const at = Math.max(0, Math.min(index, state.grants.length));
  return { ...state, grants: [...state.grants.slice(0, at), grant, ...state.grants.slice(at)] };
}

export interface GrantDocForm {
  name: string;
  category: GrantDocument['category'];
  notes: string;
}

export function newGrantDocument(
  f: GrantDocForm,
  today: string,
  makeId: () => string,
  drive?: { id: string; url?: string },
): GrantDocument {
  const d: GrantDocument = {
    id: makeId(),
    name: f.name.trim(),
    category: f.category,
    uploadedAt: today,
    notes: f.notes.trim(),
  };
  if (drive) {
    d.driveFileId = drive.id;
    d.driveFileUrl = drive.url;
  }
  return d;
}

export function addGrantDocument(g: GrantItem, d: GrantDocument): GrantItem {
  return { ...g, documents: [...(g.documents || []), d] };
}

export function removeGrantDocument(g: GrantItem, id: string): GrantItem {
  return { ...g, documents: (g.documents || []).filter((d) => d.id !== id) };
}

export function restoreGrantDocument(g: GrantItem, d: GrantDocument, index: number): GrantItem {
  const list = g.documents || [];
  if (list.some((x) => x.id === d.id)) return g;
  const at = Math.max(0, Math.min(index, list.length));
  return { ...g, documents: [...list.slice(0, at), d, ...list.slice(at)] };
}

const display = (iso: string) => (iso ? formatIsoToDisplay(iso) : '-');

/** Scheda del bando salvata su Drive (la stessa di prima, con le date come 15/05/2027). */
export function grantSummaryText(g: GrantItem): string {
  const docs = g.documents || [];
  return [
    `SCHEDA TECNICA BANDO E FINANZIAMENTO — ASSOCIAZIONE SPORTIVA DILETTANTISTICA`,
    `====================================================================`,
    `Titolo Bando: ${g.title}`,
    `Ente Erogatore / Promotore: ${g.promoter}`,
    `Stato Pratica: ${t(`grants.statuses.${g.status}`).toUpperCase()}`,
    `Scadenza Presentazione Domanda: ${display(g.submissionDeadline)}`,
    `Scadenza Rendicontazione Finale: ${display(g.reportingDeadline)}`,
    `Importo Richiesto: € ${(g.requestedAmount || 0).toFixed(2)}`,
    `Importo Approvato / Concesso: € ${(g.approvedAmount || 0).toFixed(2)}`,
    `Link Portale: ${g.portalUrl || 'N/D'}`,
    `--------------------------------------------------------------------`,
    `CARATTERISTICHE FONDAMENTALI DEL BANDO:`,
    g.keyCharacteristics || '-',
    `--------------------------------------------------------------------`,
    `CONTATTI UTILI (RUP, UFFICIO BANDI, REFERENTI):`,
    g.usefulContacts || '-',
    `--------------------------------------------------------------------`,
    `DOCUMENTAZIONE ALLEGATA (${docs.length} file):`,
    ...docs.map(
      (d, i) =>
        `${i + 1}. [${t(`grants.docCategories.${d.category}`)}] ${d.name} (${display(d.uploadedAt)})${
          d.driveFileUrl ? ` -> ${d.driveFileUrl}` : ''
        }`,
    ),
    `--------------------------------------------------------------------`,
    `NOTE OPERATIVE:`,
    g.notes || '-',
  ].join('\n');
}

export function grantSummaryFileName(g: GrantItem): string {
  return `Scheda_Bando_${g.title.replace(/[^a-zA-Z0-9]/g, '_').slice(0, 35)}.txt`;
}

/** Nome del file caricato su Drive per un bando (come prima). */
export function grantUploadName(g: GrantItem, fileName: string): string {
  return `${g.title.replace(/[^a-zA-Z0-9]/g, '_').slice(0, 25)}_${fileName}`;
}
