// Finto Google Drive in memoria, usato SOLO dai test automatici (npm run test:e2e).
// Sostituisce le funzioni di rete di src/services/googleWorkspace.ts tramite il plugin
// in e2e/vite.e2e.config.ts. Non viene mai incluso nella build di produzione.
//
// Stato ispezionabile dai test: window.__drive = { content, version, log }.
// Parametri URL: ?delay=ms (durata caricamento), failLoad=1 (primo caricamento fallisce),
// authFailSave=1 (primo salvataggio con sessione scaduta), noDb=1 (nessun database su Drive).
export * from '../../src/services/googleWorkspace';
import { DRIVE_CATEGORY_FOLDERS, DRIVE_ROOT_FOLDER_NAME } from '../../src/services/googleWorkspace';
import { createDefaultAppState, hydrateAppState, serializeAppStateCompact } from '../../src/utils/storage';

export const SEED_MEMBERS = 250;
export const SEED_VERSION = 400;

const params = new URLSearchParams(window.location.search);
const LOAD_DELAY = Number(params.get('delay') || '500');
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const w = window as any;

function seed(): string {
  const s: any = createDefaultAppState(2027);
  const base = {
    childName: 'Socio Prova', birthDate: '14/06/2016', birthPlace: 'Massa', group: '6-11',
    childFiscalCode: '', childAddress: 'Via Verde 8', parentName: 'Genitore Prova', parentFiscalCode: '',
    parentPhone: '333987654', parentEmail: 'g@example.com', membershipCardNumber: '26X1', isPaid: true,
    cardIssueDate: '2026-09-10', expiryDate: '10/09/2027', cardValidityType: 'tessera_365',
    insuranceType: 'Gold', photoConsent: true, allergies: '', notesConditions: '', formSignedAndArchived: true,
  };
  s.members = Array.from({ length: SEED_MEMBERS }, (_, i) => ({ ...base, id: 'm' + i, childName: 'Socio ' + i }));
  s.version = 120;
  s.updatedAt = '2026-12-01T10:00:00.000Z';
  s.profile = { ...s.profile, onboardingCompleted: true };
  return serializeAppStateCompact(s);
}

const drive = (w.__drive = w.__drive || { content: seed(), version: SEED_VERSION, log: [] as any[] });
const count = (json: string) => {
  try { return (JSON.parse(json).members || []).length; } catch { return -1; }
};
const nowIso = () => new Date().toISOString();

// All'avvio nessuna sessione Google è attiva (come dopo la chiusura del browser).
// window.__authResolved segnala ai test che l'avvio è finito e si può premere "Connetti".
export const initAuth = (_ok?: any, fail?: () => void) => {
  setTimeout(() => { if (fail) fail(); w.__authResolved = true; }, 50);
  return () => {};
};
export const googleSignIn = async () => ({ user: { email: 'segreteria@example.org' } as any, accessToken: 'fake' });
export const logout = async () => {};
// «Gestionale ASD» con le 7 sottocartelle, con link finti (pagina Drive e backup).
export async function ensureGestionaleDriveStructure(): Promise<any> {
  await sleep(50);
  drive.log.push({ t: Date.now(), op: 'FOLDERS' });
  const link = (id: string) => ({ id, name: id, mimeType: 'application/vnd.google-apps.folder', webViewLink: 'https://drive.example/' + id });
  const subfolders: any = {};
  for (const key of Object.keys(DRIVE_CATEGORY_FOLDERS)) subfolders[key] = link('folder-' + key);
  return { rootFolder: link('root'), subfolders };
}
export async function pruneOldDailyBackups(): Promise<any> { return 0; }
// Punti di ripristino: ogni copia resta in memoria (window.__drive.backups) e si può elencare, scaricare, ripristinare.
// window.__backupFail = true: la copia non riesce (per provare la finestra «La copia di sicurezza non è riuscita»).
export async function createDriveBackupSnapshot(state: any, reason: string): Promise<any> {
  if (w.__backupFail) throw new Error('Copia di sicurezza non riuscita (finta)');
  drive.log.push({ t: Date.now(), op: 'BACKUP:' + reason, members: (state?.members || []).length });
  drive.backups = drive.backups || [];
  const id = 'b' + (drive.backups.length + 1);
  const entry = {
    id,
    name: 'backup_' + reason + '_' + id + '.json',
    reason,
    version: state?.version || 1,
    modifiedTime: nowIso(),
    webViewLink: 'https://drive.example/' + id,
  };
  drive.backups.push({ ...entry, content: JSON.stringify(state) });
  return entry;
}
export async function listDriveBackups(): Promise<any[]> {
  await sleep(50);
  return [...(drive.backups || [])].reverse().map(({ content: _c, ...entry }: any) => entry);
}
export async function loadDriveBackupById(id: string): Promise<any> {
  await sleep(50);
  const b = (drive.backups || []).find((x: any) => x.id === id);
  if (!b) throw new Error('NOT_FOUND');
  return hydrateAppState(JSON.parse(b.content));
}
// Archivi degli anni chiusi su Drive (un file per anno).
export async function saveArchivedYearFileToDrive(archivedYear: any): Promise<any> {
  await sleep(50);
  drive.archives = drive.archives || {};
  const fileId = 'archivio_' + archivedYear.year;
  drive.archives[fileId] = JSON.stringify(archivedYear);
  drive.log.push({ t: Date.now(), op: 'ARCHIVE:' + archivedYear.year });
  return { fileId, webViewLink: 'https://drive.example/' + fileId };
}
export async function loadArchivedYearFileFromDrive(fileId: string): Promise<any> {
  await sleep(50);
  const text = (drive.archives || {})[fileId];
  if (!text) throw new Error('NOT_FOUND');
  return JSON.parse(text);
}
export async function checkDriveFileVersion(id: string): Promise<any> {
  return { id, version: String(drive.version), modifiedTime: nowIso(), trashed: false };
}
export async function loadLiveDatabaseFileById(id: string): Promise<any> {
  return { fileId: id, content: drive.content, driveVersion: String(drive.version), modifiedTime: nowIso() };
}
export async function loadLiveDatabaseFromDrive(): Promise<any> {
  drive.log.push({ t: Date.now(), op: 'load-start' });
  if (params.get('failLoad') && !w.__failedOnce) {
    w.__failedOnce = true;
    await sleep(300);
    drive.log.push({ t: Date.now(), op: 'load-FAILED' });
    throw new Error('REMOTE_UNREADABLE');
  }
  await sleep(LOAD_DELAY);
  if (params.get('noDb') && !w.__dbCreated) {
    drive.log.push({ t: Date.now(), op: 'load-NODB' });
    return null;
  }
  drive.log.push({ t: Date.now(), op: 'load-read', members: count(drive.content), version: drive.version });
  return { fileId: 'db1', content: drive.content, driveVersion: String(drive.version), modifiedTime: nowIso() };
}
export async function saveLiveDatabaseToDrive(json: string, fileId?: string, opts?: any): Promise<any> {
  if (params.get('authFailSave') && !w.__authFailed) {
    w.__authFailed = true;
    drive.log.push({ t: Date.now(), op: 'save-AUTH_REQUIRED' });
    throw new Error('AUTH_REQUIRED');
  }
  const expected = opts?.expectedDriveVersion;
  if (expected && String(expected) !== String(drive.version)) {
    drive.log.push({ t: Date.now(), op: 'save-REJECTED', expected });
    throw new Error('REMOTE_CHANGED');
  }
  drive.log.push({ t: Date.now(), op: 'save-start' });
  // ?saveDelay=ms simula un salvataggio lento (le modifiche fatte nel frattempo si accodano)
  if (params.get('saveDelay')) await sleep(Number(params.get('saveDelay')));
  if (params.get('noDb')) w.__dbCreated = true;
  drive.content = json;
  drive.version++;
  drive.log.push({ t: Date.now(), op: 'SAVE', knownFileId: fileId ?? null, expectedVersion: expected ?? null, members: count(json) });
  return { id: 'db1', name: 'database_gestionale_asd.json', version: String(drive.version) };
}

// Caricamento di file su Drive (PDF delle ricevute ecc.). ?uploadDelay=ms simula una rete lenta.
// Con existingFileId aggiorna il file esistente invece di crearne uno nuovo, come Drive.
// Il file finisce nella cartella indicata (folderId, o quella della categoria) e compare in listDriveFiles.
export async function uploadFileToDrive(params: {
  name: string;
  existingFileId?: string;
  mimeType?: string;
  folderId?: string;
  category?: keyof typeof DRIVE_CATEGORY_FOLDERS;
}): Promise<any> {
  drive.uploads = drive.uploads || [];
  await sleep(Number(params && (new URLSearchParams(window.location.search).get('uploadDelay') || '100')));
  const id = params.existingFileId || 'file' + (drive.uploads.length + 1);
  const parent = params.folderId || (params.category ? 'folder-' + params.category : 'root');
  drive.log.push({ t: Date.now(), op: params.existingFileId ? 'UPLOAD-UPDATE' : 'UPLOAD-NEW', name: params.name });
  drive.uploads.push({ id, name: params.name, existing: !!params.existingFileId, parent, mimeType: params.mimeType });
  return { id, name: params.name, webViewLink: 'https://drive.example/' + id };
}

// Cartelle di Drive: «Gestionale ASD» e le sottocartelle per categoria, con link finti.
export async function getOrCreateDriveCategoryFolder(category: keyof typeof DRIVE_CATEGORY_FOLDERS): Promise<any> {
  await sleep(50);
  drive.log.push({ t: Date.now(), op: 'FOLDER:' + category });
  const folder = (id: string, name: string) => ({
    id,
    name,
    mimeType: 'application/vnd.google-apps.folder',
    webViewLink: 'https://drive.example/' + id,
  });
  return {
    rootFolder: folder('root', DRIVE_ROOT_FOLDER_NAME),
    categoryFolder: folder('folder-' + category, DRIVE_CATEGORY_FOLDERS[category].folderName),
  };
}

// Elenco dei file: capisce solo «'<cartella>' in parents»; ogni altra ricerca risponde vuota.
export async function listDriveFiles(query?: string): Promise<any[]> {
  await sleep(50);
  if ((query || '').includes('google-apps.spreadsheet')) {
    return allSheets().map((sh: any) => ({
      id: sh.id,
      name: sh.title,
      mimeType: 'application/vnd.google-apps.spreadsheet',
      webViewLink: sh.url,
      createdTime: nowIso(),
      modifiedTime: nowIso(),
    }));
  }
  const parent = /'([^']+)' in parents/.exec(query || '')?.[1];
  if (!parent) return [];
  return (drive.uploads || [])
    .filter((f: any) => f.parent === parent && !f.deleted)
    .map((f: any) => ({
      id: f.id,
      name: f.name,
      mimeType: f.mimeType || 'application/octet-stream',
      webViewLink: 'https://drive.example/' + f.id,
      createdTime: nowIso(),
      modifiedTime: nowIso(),
    }));
}

export async function deleteDriveFile(fileId: string): Promise<void> {
  await sleep(50);
  drive.log.push({ t: Date.now(), op: 'DELETE:' + fileId });
  const f = (drive.uploads || []).find((x: any) => x.id === fileId);
  if (f) f.deleted = true;
}

// Finto Gmail: registra l'email invece di spedirla. ?gmailFail=1 fa fallire il primo invio.
export async function sendGmailMessageWithAttachment(msg: {
  to: string;
  subject: string;
  bodyText: string;
  attachmentFileName: string;
  attachmentPdfBlob: Blob;
}): Promise<any> {
  await sleep(100);
  if (params.get('gmailFail') && !w.__gmailFailed) {
    w.__gmailFailed = true;
    drive.log.push({ t: Date.now(), op: 'GMAIL-FAILED' });
    throw new Error('Gmail non raggiungibile');
  }
  drive.gmail = drive.gmail || [];
  drive.gmail.push({
    to: msg.to,
    subject: msg.subject,
    body: msg.bodyText,
    attachment: msg.attachmentFileName,
    attachmentType: msg.attachmentPdfBlob?.type,
    attachmentSize: msg.attachmentPdfBlob?.size ?? 0,
  });
  drive.log.push({ t: Date.now(), op: 'GMAIL:' + msg.to });
  return { id: 'gmail' + drive.gmail.length, threadId: 't1' };
}

// Finto Google Moduli: le risposte stanno in window.__forms[formId] = [{ _responseId, 'Nome e cognome bimbo': … }].
// Un modulo assente risponde come Google ("non trovato"); ?formsAuthFail=1 simula la sessione scaduta.
export async function fetchGoogleFormResponses(formId: string): Promise<any> {
  await sleep(50);
  if (params.get('formsAuthFail')) throw new Error('AUTH_REQUIRED');
  const responses = (w.__forms || {})[formId];
  drive.log.push({ t: Date.now(), op: 'FORM:' + formId });
  if (!responses) throw new Error('Modulo Google non trovato');
  return { formTitle: 'Modulo', questionsMap: {}, responses: responses.map((r: any) => ({ ...r })) };
}

// Finti Fogli Google (pacchetto D-6). I fogli creati dall'app stanno in window.__drive.sheets; i test possono
// prepararne altri in window.__sheets = { <id>: { title, tabs: { <scheda>: string[][] } } } (addInitScript).
function allSheets(): any[] {
  const extra = Object.entries(w.__sheets || {}).map(([id, sh]: [string, any]) => ({
    id,
    title: sh.title,
    url: 'https://sheets.example/' + id,
    tabs: sh.tabs,
  }));
  return [...(drive.sheets || []), ...extra];
}

export async function createAndPopulateSpreadsheet(
  title: string,
  tabs: { sheetTitle: string; rows: (string | number | boolean)[][] }[],
  category?: string,
): Promise<any> {
  await sleep(100);
  drive.sheets = drive.sheets || [];
  const id = 'sheet' + (drive.sheets.length + 1);
  const url = 'https://sheets.example/' + id;
  const byTab: Record<string, any[][]> = {};
  for (const tab of tabs) byTab[tab.sheetTitle] = tab.rows;
  drive.sheets.push({ id, title, url, tabs: byTab, category });
  drive.log.push({ t: Date.now(), op: 'SHEET:' + title });
  return { spreadsheetId: id, spreadsheetUrl: url };
}

export async function getSpreadsheetMetadata(spreadsheetId: string): Promise<any> {
  await sleep(50);
  const sh = allSheets().find((x) => x.id === spreadsheetId);
  if (!sh) throw new Error('Foglio Google non trovato');
  return { spreadsheetId, title: sh.title, spreadsheetUrl: sh.url, sheets: Object.keys(sh.tabs || {}) };
}

export async function readSpreadsheetSheet(spreadsheetId: string, sheetName: string): Promise<string[][]> {
  await sleep(50);
  const sh = allSheets().find((x) => x.id === spreadsheetId);
  if (!sh) throw new Error('Foglio Google non trovato');
  drive.log.push({ t: Date.now(), op: 'READ:' + spreadsheetId + ':' + sheetName });
  return ((sh.tabs || {})[sheetName] || []).map((r: any[]) => r.map((c) => String(c ?? '')));
}

// Finto «crea Modulo Google»: registra il titolo e risponde con link finti.
export async function createGoogleFormForActivity(p: { title: string; formType: string; customFields?: any[] }): Promise<any> {
  await sleep(100);
  drive.createdForms = drive.createdForms || [];
  const formId = 'gform' + (drive.createdForms.length + 1);
  drive.createdForms.push({ formId, title: p.title, formType: p.formType, fields: (p.customFields || []).length });
  drive.log.push({ t: Date.now(), op: 'GFORM:' + p.title });
  return {
    formId,
    responderUri: 'https://forms.example/' + formId,
    editUri: 'https://forms.example/' + formId + '/edit',
    title: p.title,
  };
}
