import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { renderToStaticMarkup } from 'react-dom/server';
import { BackupView } from './BackupView';
import { ReceiptConfigView } from './ReceiptConfigView';
import type { AppState } from '../types';
import {
  INITIAL_ASSOCIATION_PROFILE,
  INITIAL_ARCHIVED_YEARS,
  INITIAL_ASSEMBLIES,
  INITIAL_BOOKINGS,
  INITIAL_CASH_SUMMARY,
  INITIAL_EVENTS,
  INITIAL_GADGETS,
  INITIAL_GADGET_ORDERS,
  INITIAL_GRANTS,
  INITIAL_MEMBERS,
  INITIAL_ROLES,
  INITIAL_STAFF,
  INITIAL_TRANSACTIONS,
} from '../data/initialData';

// Redesign tappa 2a — Le pagine contenitore (Archivio, Ricevute) mostrano una parte alla volta.

const noop = () => {};
const asyncNoop = async () => {};

const appState: AppState = {
  schemaVersion: 1,
  version: 1,
  updatedAt: '2026-12-09T00:00:00.000Z',
  updatedBy: 'test',
  profile: INITIAL_ASSOCIATION_PROFILE,
  ...INITIAL_CASH_SUMMARY,
  members: INITIAL_MEMBERS,
  transactions: INITIAL_TRANSACTIONS,
  recurringExpenses: [],
  events: INITIAL_EVENTS,
  bookings: INITIAL_BOOKINGS,
  gadgets: INITIAL_GADGETS,
  gadgetOrders: INITIAL_GADGET_ORDERS,
  staff: INITIAL_STAFF,
  roles: INITIAL_ROLES,
  assemblies: INITIAL_ASSEMBLIES,
  grants: INITIAL_GRANTS,
  archivedYears: INITIAL_ARCHIVED_YEARS,
  receipts: [],
};

const decode = (html: string): string =>
  html
    .replace(/&quot;/g, '"')
    .replace(/&#x27;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&');

type BackupPart = 'drive' | 'year' | 'import-export' | 'association' | 'reset';

/** Un testo caratteristico per ogni blocco di BackupView, raggruppati per parte. */
const BACKUP_BLOCKS: Record<BackupPart, string[]> = {
  drive: ['Salvataggio su File Locale PC', 'Archivio Cloud Google Drive', 'Scarica Backup Sul Computer'],
  year: ['Gestione Multi-Anno', 'Annualità Archiviate nello Storico'],
  'import-export': [
    'Strumenti Google Sheets',
    'Modelli Excel Vuoti Scaricabili',
    'Ripristina da File Backup',
    'Esporta Contabilità',
  ],
  association: ['Dati Istituzionali della tua ASD', 'Timbro Ufficiale ASD, Firma Presidente'],
  reset: ['Reset Gestionale Vuoto'],
};
const PARTS = Object.keys(BACKUP_BLOCKS) as BackupPart[];

const renderBackup = (part?: BackupPart): string =>
  decode(
    renderToStaticMarkup(
      <BackupView
        part={part}
        appState={appState}
        googleUserEmail="segreteria@example.org"
        onGoogleSignIn={asyncNoop}
        onGoogleLogout={asyncNoop}
        onRestoreState={noop}
        onResetToDefaults={noop}
        onArchiveFiscalYear={() => null}
        onUpdateProfile={noop}
        onImportMembers={noop}
        onImportTransactions={noop}
      />,
    ),
  );

describe('BackupView divisa in parti', () => {
  it('senza parte mostra tutti i blocchi, come oggi', () => {
    const html = renderBackup();
    for (const text of Object.values(BACKUP_BLOCKS).flat()) assert.ok(html.includes(text), text);
  });

  for (const part of PARTS) {
    it(`parte "${part}": solo i suoi blocchi`, () => {
      const html = renderBackup(part);
      for (const text of BACKUP_BLOCKS[part]) assert.ok(html.includes(text), `manca ${text}`);
      for (const other of PARTS.filter((p) => p !== part)) {
        for (const text of BACKUP_BLOCKS[other]) assert.ok(!html.includes(text), `non deve esserci ${text}`);
      }
    });
  }

  it('ogni blocco compare in esattamente una parte', () => {
    const rendered = PARTS.map(renderBackup);
    for (const text of Object.values(BACKUP_BLOCKS).flat()) {
      assert.equal(rendered.filter((html) => html.includes(text)).length, 1, text);
    }
  });

  it('la parte "year" non ha il selettore rapido dell\'anno', () => {
    assert.ok(!renderBackup('year').includes('btn-quick-year-'));
  });
});

const renderReceipts = (part?: 'registry' | 'receipt-settings'): string =>
  decode(
    renderToStaticMarkup(
      <ReceiptConfigView part={part} profile={INITIAL_ASSOCIATION_PROFILE} members={[]} receipts={[]} onUpdateProfile={noop} />,
    ),
  );

describe('ReceiptConfigView divisa in parti', () => {
  const REGISTRY = ['receipts-registry-panel', 'Registro Progressivo Ricevute Emesse'];
  const SETTINGS = ['input-file-timbro-asd', 'Pannello di Configurazione Ricevute'];

  it('senza parte mostra tutto, come oggi', () => {
    const html = renderReceipts();
    for (const text of [...REGISTRY, ...SETTINGS]) assert.ok(html.includes(text), text);
  });

  it('"registry": il registro, non le impostazioni', () => {
    const html = renderReceipts('registry');
    for (const text of REGISTRY) assert.ok(html.includes(text), text);
    for (const text of SETTINGS) assert.ok(!html.includes(text), text);
  });

  it('"receipt-settings": le impostazioni, non il registro', () => {
    const html = renderReceipts('receipt-settings');
    for (const text of SETTINGS) assert.ok(html.includes(text), text);
    for (const text of REGISTRY) assert.ok(!html.includes(text), text);
  });
});
