import test from 'node:test';
import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import * as XLSX from 'xlsx';
import {
  buildAccountingSpreadsheetTabs,
  exportArchivedYearToExcel,
  exportReceiptsRegistryToExcel,
  exportMembersToCSV,
  exportTransactionsToCSV,
} from './export';
import { archiveFiscalYearState, createDefaultAppState } from './storage';
import {
  createAndPopulateSpreadsheet,
  updateMembersGoogleSheet,
} from '../services/googleWorkspace';
import type { AppState, ArchivedFiscalYear, IssuedReceipt, Member } from '../types';

// Valori reali che iniziano con + - = @ (telefoni, note, descrizioni)
const PHONE = '+39 349 0000000';
const DESC = '- Rimborso spese trasferta';

// ---------------------------------------------------------------------------
// Helper: esegue un export .xlsx in una cartella temporanea e rilegge il file
// ---------------------------------------------------------------------------
async function runXlsxExport(fn: () => Promise<void>): Promise<XLSX.WorkBook> {
  if (typeof (XLSX as any).set_fs === 'function') (XLSX as any).set_fs(fs); // xlsx 0.20.x in Node; la 0.18.x non lo espone
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fix7-'));
  const prev = process.cwd();
  process.chdir(dir);
  try {
    await fn();
    const files = fs.readdirSync(dir).filter((f) => f.endsWith('.xlsx'));
    assert.equal(files.length, 1, 'deve essere stato scritto un file .xlsx');
    return XLSX.read(fs.readFileSync(path.join(dir, files[0])));
  } finally {
    process.chdir(prev);
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

function allCellValues(wb: XLSX.WorkBook): unknown[] {
  return wb.SheetNames.flatMap((n) =>
    (XLSX.utils.sheet_to_json(wb.Sheets[n], { header: 1, raw: true }) as unknown[][]).flat()
  );
}

// Helper: cattura il testo del CSV che downloadFile() passerebbe al browser
async function captureCsv(fn: () => void): Promise<string> {
  const g = globalThis as any;
  let blob: Blob | null = null;
  const prevDoc = g.document;
  const prevCreate = URL.createObjectURL;
  const prevRevoke = URL.revokeObjectURL;
  g.document = {
    createElement: () => ({ click() {} }),
    body: { appendChild() {}, removeChild() {} },
  };
  URL.createObjectURL = (b: Blob) => {
    blob = b;
    return 'blob:fake';
  };
  URL.revokeObjectURL = () => {};
  try {
    fn();
  } finally {
    g.document = prevDoc;
    URL.createObjectURL = prevCreate;
    URL.revokeObjectURL = prevRevoke;
  }
  assert.ok(blob, 'il CSV deve essere stato generato');
  return (blob as Blob).text();
}

function member(overrides: Partial<Member> = {}): Member {
  return {
    id: 'm-1',
    childName: 'Rossi Anna',
    birthDate: '2015-04-02',
    group: '6-11',
    childFiscalCode: 'RSSNNA15D42E715X',
    parentName: 'Rossi Mario',
    parentPhone: PHONE,
    parentEmail: 'mario@example.com',
    membershipCardNumber: 'T-001',
    isPaid: true,
    expiryDate: '2026-12-31',
    insuranceType: 'Base',
    ...overrides,
  } as Member;
}

// ---------------------------------------------------------------------------
// 2.1 Apostrofi: niente apostrofo in Excel (.xlsx) e Google Sheets (RAW)
// ---------------------------------------------------------------------------

test('FIX 7: Excel contabilità e dati per Google Sheets conservano il testo identico', () => {
  const tabs = buildAccountingSpreadsheetTabs({
    transactions: [
      { id: 'tx-1', date: '2026-03-10', category: 'Altro', income: null, expense: 40, method: 'Contanti', description: DESC },
    ],
    initialFund: 0,
    initialFundBank: 0,
    initialFundCash: 0,
    fiscalYear: 2026,
    associationName: 'ASD Prova',
  });
  const cells = tabs.flatMap((t) => t.rows.flat());
  assert.ok(cells.includes(DESC), 'la descrizione deve restare "- Rimborso spese trasferta"');
  assert.ok(!cells.includes(`'${DESC}`), 'nessun apostrofo aggiunto');
});

test('FIX 7: Registro ricevute .xlsx senza apostrofi', async () => {
  const receipt = {
    id: 'r-1',
    year: 2026,
    progressive: 1,
    number: '1/2026',
    issueDate: '2026-03-10',
    status: 'emessa',
    payerName: 'Rossi Mario',
    description: DESC,
    amount: 120,
    paymentMethod: 'Bonifico',
  } as unknown as IssuedReceipt;
  const wb = await runXlsxExport(() =>
    exportReceiptsRegistryToExcel({ receipts: [receipt], associationName: 'ASD Prova', filterYear: 2026 })
  );
  const cells = allCellValues(wb);
  assert.ok(cells.includes(DESC));
  assert.ok(!cells.includes(`'${DESC}`));
});

test('FIX 7: Archivio annualità .xlsx: il telefono resta +39 …', async () => {
  const archived = {
    id: 'arch-2026',
    year: 2026,
    archivedAt: '2027-01-02',
    summary: {
      initialFund: 0, totalIncome: 0, totalExpense: 0, netBalance: 0,
      finalTotalBalance: 0, finalBankBalance: 0, finalCashBalance: 0,
      membersCount: 1, eventsCount: 0, bookingsCount: 0,
    },
    transactions: [],
    events: [],
    bookings: [],
    gadgetOrders: [],
    membersSnapshot: [member()],
  } as unknown as ArchivedFiscalYear;
  const wb = await runXlsxExport(() => exportArchivedYearToExcel(archived, 'ASD Prova'));
  const cells = allCellValues(wb);
  assert.ok(cells.includes(PHONE), 'il telefono deve restare "+39 349 0000000"');
  assert.ok(!cells.includes(`'${PHONE}`));
});

// Finto Google Sheets: cattura i valori inviati
function installFakeSheets() {
  const g = globalThis as any;
  const store = new Map<string, string>([
    ['apuacamp_google_oauth_token', 'fake-token'],
    ['apuacamp_google_oauth_expiry', String(Date.now() + 3_600_000)],
  ]);
  const prevWindow = g.window;
  const prevFetch = g.fetch;
  g.window = {
    sessionStorage: {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
      removeItem: (k: string) => void store.delete(k),
    },
  };
  const sentValues: unknown[] = [];
  g.fetch = async (input: string, init?: any) => {
    const url = String(input);
    const json = (data: unknown, status = 200) =>
      new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json' } });
    const body = typeof init?.body === 'string' ? JSON.parse(init.body) : undefined;
    if (url.includes('sheets.googleapis.com')) {
      if (body?.values) sentValues.push(...body.values.flat());
      if (Array.isArray(body?.data)) body.data.forEach((d: any) => sentValues.push(...d.values.flat()));
      if (url.endsWith('/spreadsheets') && init?.method === 'POST') {
        return json({ spreadsheetId: 'sheet-1', spreadsheetUrl: 'https://docs.google.com/spreadsheets/d/sheet-1' });
      }
      return json({ spreadsheetId: 'sheet-1', properties: { title: 'Soci' }, sheets: [{ properties: { title: 'Anagrafica_Soci' } }] });
    }
    // Drive (cartelle): non serve per questo test
    return json({ error: { message: 'non disponibile nel test' } }, 404);
  };
  return {
    sentValues,
    restore() {
      g.fetch = prevFetch;
      g.window = prevWindow;
    },
  };
}

test('FIX 7: Google Sheets (valueInputOption RAW) riceve il testo senza apostrofo', async () => {
  const fake = installFakeSheets();
  try {
    await updateMembersGoogleSheet('sheet-1', [['Telefono'], [PHONE]]);
    await createAndPopulateSpreadsheet('Contabilità', [{ sheetTitle: 'Libro_Cassa', rows: [['Descrizione'], [DESC]] }]);
  } finally {
    fake.restore();
  }
  assert.ok(fake.sentValues.includes(PHONE), 'Foglio Soci: telefono identico');
  assert.ok(fake.sentValues.includes(DESC), 'Foglio Contabilità: descrizione identica');
  assert.ok(!fake.sentValues.includes(`'${PHONE}`));
  assert.ok(!fake.sentValues.includes(`'${DESC}`));
});

// ---------------------------------------------------------------------------
// 2.1 CSV: l'apostrofo resta (protezione), e ogni campo è tra virgolette
// ---------------------------------------------------------------------------

test('FIX 7: CSV soci: protezione con apostrofo mantenuta e colonne non spezzate da ";"', async () => {
  const csv = await captureCsv(() =>
    exportMembersToCSV([member({ group: 'Gruppo A; pomeriggio', insuranceType: 'Base' })], 'ASD Prova')
  );
  const lines = csv.replace(/^﻿/, '').split('\r\n');
  assert.ok(lines[1].includes(`"'${PHONE}"`), 'nel CSV il telefono è protetto con apostrofo');
  assert.ok(lines[1].includes('"Gruppo A; pomeriggio"'), 'un ";" nel testo non deve creare una colonna in più');
});

test('FIX 7: CSV cassa: una categoria con ";" resta in una sola colonna', async () => {
  const csv = await captureCsv(() =>
    exportTransactionsToCSV(
      [{ id: 't', date: '2026-01-10', category: 'Varie; extra', income: 10, expense: null, method: 'Bonifico', description: 'x' }],
      'ASD Prova'
    )
  );
  const row = csv.replace(/^﻿/, '').split('\r\n')[1];
  assert.ok(row.includes('"Varie; extra"'));
  assert.equal(row.split(';').length, 7, '6 colonne + il ";" dentro la categoria tra virgolette');
});

// ---------------------------------------------------------------------------
// 2.7 Chiusura anno: assemblea "Approvazione Rendiconto" + nuovo Foglio contabilità
// ---------------------------------------------------------------------------

function stateFor2026(): AppState {
  const base = createDefaultAppState(2026);
  return {
    ...base,
    profile: {
      ...base.profile,
      accountingGoogleSheetId: 'sheet-2026',
      accountingGoogleSheetUrl: 'https://docs.google.com/spreadsheets/d/sheet-2026',
    },
    transactions: [
      { id: 'tx-1', date: '2026-05-01', category: 'Tessere', income: 500, expense: null, method: 'Bonifico', description: 'Quote' },
    ],
  };
}

test('FIX 7: la chiusura del 2026 crea l\'assemblea "Approvazione Rendiconto 2026" entro il 30/04/2027', () => {
  const { nextState } = archiveFiscalYearState(stateFor2026(), 2027);
  const asm = nextState.assemblies.filter((a) => a.type === 'ordinaria_rendiconto' && a.fiscalYear === 2026);
  assert.equal(asm.length, 1);
  assert.match(asm[0].title, /Approvazione Rendiconto.*2026/);
  assert.equal(asm[0].approvalDeadline, '2027-04-30');
  assert.equal(asm[0].status, 'da_convocare');
});

test('FIX 7: se l\'assemblea del 2026 esiste già non viene duplicata né modificata', () => {
  const s = stateFor2026();
  const existing = {
    id: 'asm-mia',
    fiscalYear: 2026,
    title: 'Assemblea soci 2026 (già convocata)',
    type: 'ordinaria_rendiconto' as const,
    scheduledDate: '2027-04-10',
    approvalDeadline: '2027-04-30',
    status: 'convocata' as const,
  };
  const { nextState } = archiveFiscalYearState({ ...s, assemblies: [existing] }, 2027);
  assert.deepEqual(nextState.assemblies, [existing]);
});

test('FIX 7: dopo la chiusura il Foglio contabilità del 2026 non viene più sovrascritto', () => {
  const { nextState, archivedRecord } = archiveFiscalYearState(stateFor2026(), 2027);
  assert.equal(nextState.profile.accountingGoogleSheetId, undefined);
  assert.equal(nextState.profile.accountingGoogleSheetUrl, undefined);
  // il link al foglio dell'anno chiuso resta nell'archivio
  assert.equal(archivedRecord.accountingGoogleSheetId, 'sheet-2026');
  assert.equal(archivedRecord.accountingGoogleSheetUrl, 'https://docs.google.com/spreadsheets/d/sheet-2026');
});
