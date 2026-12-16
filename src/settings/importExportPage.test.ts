import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createDefaultAppState } from '../utils/storage';
import {
  EXCEL_TEMPLATES,
  buildSpreadsheetTabs,
  pickImportTab,
  resolveSheetId,
  spreadsheetTitle,
} from './importExportPage';

const SHEET_ID = '1AbCdEfGhIjKlMnOpQrStUvWxYz012345';

test('modelli Excel: i quattro tipi di prima, nello stesso ordine', () => {
  assert.deepEqual(
    EXCEL_TEMPLATES.map((t) => t.type),
    ['soci', 'cassa', 'eventi', 'gadget'],
  );
});

test('scheda da importare: per i soci cerca «soci», «anagrafica» o «tesser»', () => {
  assert.equal(pickImportTab(['Riepilogo', 'Anagrafica_Soci', 'Flusso_Cassa'], 'soci'), 'Anagrafica_Soci');
  assert.equal(pickImportTab(['Foglio1', 'Tesserati'], 'soci'), 'Tesserati');
});

test('scheda da importare: per la cassa salta il riepilogo e cerca cassa, flusso o movimenti', () => {
  assert.equal(pickImportTab(['Riepilogo cassa', 'Libro_Cassa'], 'cassa'), 'Libro_Cassa');
  assert.equal(pickImportTab(['Anagrafica_Soci', 'Flusso_Cassa'], 'cassa'), 'Flusso_Cassa');
});

test('scheda da importare: se nessuna corrisponde prende la prima; senza schede «Sheet1»', () => {
  assert.equal(pickImportTab(['Dati', 'Altro'], 'cassa'), 'Dati');
  assert.equal(pickImportTab(['Unica'], 'soci'), 'Unica');
  assert.equal(pickImportTab([], 'soci'), 'Sheet1');
});

test('link del foglio: il link incollato vince sul foglio scelto', () => {
  assert.deepEqual(resolveSheetId(`https://docs.google.com/spreadsheets/d/${SHEET_ID}/edit`, 'scelto'), {
    id: SHEET_ID,
  });
});

test('link del foglio: senza link usa il foglio scelto; senza niente chiede di sceglierne uno', () => {
  assert.deepEqual(resolveSheetId('  ', 'scelto'), { id: 'scelto' });
  assert.deepEqual(resolveSheetId('', ''), { error: 'settings.importExport.sheet.required' });
});

test('link del foglio: un testo che non è un foglio Google è un errore (prima si usava in silenzio il foglio scelto)', () => {
  assert.deepEqual(resolveSheetId('https://example.com/qualcosa', 'scelto'), {
    error: 'settings.importExport.sheet.invalidLink',
  });
});

test('titolo del foglio Google: Gestionale_<nome>_<anno>_<data>', () => {
  assert.equal(
    spreadsheetTitle('A.S.D. Monti & Mare', 2027, '2027-05-15'),
    'Gestionale_A_S_D_Monti_Mare_2027_2027-05-15',
  );
  assert.equal(spreadsheetTitle('', 2027, '2027-05-15'), 'Gestionale_ASD_2027_2027-05-15');
});

test('foglio Google con tutti i dati: quattro schede con intestazione e una riga per elemento', () => {
  const s = createDefaultAppState(2027);
  s.members = [
    {
      ...(s.members[0] ?? {}),
      id: 'm1',
      childName: 'Anna Verdi',
      isPaid: true,
      photoConsent: false,
      confirmationEmailSent: undefined,
    } as never,
  ];
  s.transactions = [
    { id: 't1', date: '2027-05-15', category: 'Quote', income: 50, method: 'Contanti', description: 'Quota' } as never,
  ];
  s.bookings = [];
  s.gadgetOrders = [];
  const tabs = buildSpreadsheetTabs(s);
  assert.deepEqual(
    tabs.map((t) => t.sheetTitle),
    ['Anagrafica_Soci', 'Flusso_Cassa', 'Iscritti_Eventi', 'Ordini_Gadget'],
  );
  assert.equal(tabs[0].rows.length, 2);
  assert.equal(tabs[0].rows[0].length, 18);
  assert.equal(tabs[0].rows[1][0], 'Anna Verdi');
  assert.equal(tabs[0].rows[1][11], 'SI');
  assert.equal(tabs[0].rows[1][14], 'NO');
  assert.equal(tabs[0].rows[1][17], 'SI');
  assert.deepEqual(tabs[1].rows[1], ['2027-05-15', 'Quote', 50, '', 'Contanti', 'Quota']);
  assert.equal(tabs[2].rows.length, 1);
  assert.equal(tabs[3].rows.length, 1);
});
