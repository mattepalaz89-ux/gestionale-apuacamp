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

// Dati associazione, Azzera (D-4), Drive e backup, Anno e archivio (D-5) hanno pagine loro in src/settings:
// BackupView è rimasta solo Importa ed esporta.
const IMPORT_EXPORT_BLOCKS = [
  'Strumenti Google Sheets',
  'Modelli Excel Vuoti Scaricabili',
  'Ripristina da File Backup',
  'Esporta Contabilità',
];
const MOVED_BLOCKS = [
  'Salvataggio su File Locale PC',
  'Archivio Cloud Google Drive',
  'Scarica Backup Sul Computer',
  'Gestione Multi-Anno',
  'Annualità Archiviate nello Storico',
  'btn-quick-year-',
];

const renderBackup = (): string =>
  decode(
    renderToStaticMarkup(
      <BackupView
        appState={appState}
        googleUserEmail="segreteria@example.org"
        onRestoreState={noop}
        onUpdateProfile={noop}
        onImportMembers={noop}
        onImportTransactions={noop}
      />,
    ),
  );

describe('BackupView: solo Importa ed esporta', () => {
  it('mostra i blocchi di Importa ed esporta', () => {
    const html = renderBackup();
    for (const text of IMPORT_EXPORT_BLOCKS) assert.ok(html.includes(text), text);
  });

  it('non mostra più Drive e backup né Anno e archivio (ora in src/settings)', () => {
    const html = renderBackup();
    for (const text of MOVED_BLOCKS) assert.ok(!html.includes(text), text);
  });
});

const renderReceipts = (): string =>
  decode(
    renderToStaticMarkup(
      <ReceiptConfigView part="receipt-settings" profile={INITIAL_ASSOCIATION_PROFILE} members={[]} onUpdateProfile={noop} />,
    ),
  );

describe('ReceiptConfigView: solo modelli e impostazioni (il registro è nella pagina Ricevute, redesign 2b-7)', () => {
  it('mostra le impostazioni e non il registro', () => {
    const html = renderReceipts();
    for (const text of ['input-file-timbro-asd', 'Pannello di Configurazione Ricevute']) assert.ok(html.includes(text), text);
    for (const text of ['receipts-registry-panel', 'Registro Progressivo Ricevute Emesse', 'Regole 730']) {
      assert.ok(!html.includes(text), text);
    }
  });
});
