import { test, mock } from 'node:test';
import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import * as XLSX from 'xlsx';
import * as dates from './dates';
import {
  createDefaultAppState,
  hydrateAppState,
  migrateState,
  parseBackupJSON,
  resetToEmpty2027,
} from './storage';
import { normalizeTransactionDate, downloadEmptyExcelTemplate } from './csvExcelImporter';
import { resolveDynamicTextPlaceholders } from './formAndReceiptTemplates';
import { extractReceiptYearFromDate } from './receipts';

// Orologio finto: siamo nel 2031. Nessun anno scritto nel codice (2026–2029) deve comparire.
const FAKE_NOW = new Date('2031-06-15T10:00:00');

function withClock<T>(fn: () => T): T {
  mock.timers.enable({ apis: ['Date'], now: FAKE_NOW });
  try {
    return fn();
  } finally {
    mock.timers.reset();
  }
}

// Le funzioni nuove si leggono dal modulo, così un test fallisce da solo se manca la funzione
const d = dates as any;
async function affiliation(): Promise<any> {
  try {
    return await import('./affiliation');
  } catch {
    return {};
  }
}

// ---------------------------------------------------------------------------
// Anno predefinito = anno in corso
// ---------------------------------------------------------------------------

test('FIX 8: una nuova associazione parte dall\'anno in corso, non dal 2027', () => {
  withClock(() => {
    assert.equal(createDefaultAppState().profile.activeYear, 2031);
    assert.equal(resetToEmpty2027().profile.activeYear, 2031);
    assert.equal(hydrateAppState(null).profile.activeYear, 2031);
  });
});

test('FIX 8: dati senza anno attivo (vecchi backup) ricevono l\'anno in corso', () => {
  withClock(() => {
    assert.equal(migrateState({ profile: { name: 'ASD Prova' } }).profile.activeYear, 2031);
    assert.equal(parseBackupJSON('{"members":[]}')?.profile.activeYear, 2031);
  });
});

test('FIX 8: un anno attivo già salvato non cambia', () => {
  withClock(() => {
    assert.equal(migrateState({ profile: { name: 'ASD Prova', activeYear: 2026 } }).profile.activeYear, 2026);
  });
});

test('FIX 8: importazione cassa, data senza anno ("15/03") → anno in corso', () => {
  withClock(() => {
    assert.equal(normalizeTransactionDate('15/03'), '2031-03-15');
  });
});

test('FIX 8: anno della ricevuta da una data non valida → anno in corso', () => {
  withClock(() => {
    assert.equal(extractReceiptYearFromDate('data-non-valida'), 2031);
  });
});

test('FIX 8: selettore anni: dall\'anno scorso a due anni avanti, più l\'anno attivo', () => {
  assert.equal(typeof d.buildYearOptions, 'function', 'serve buildYearOptions in dates.ts');
  withClock(() => {
    assert.deepEqual(d.buildYearOptions(2031), [2030, 2031, 2032, 2033]);
    assert.deepEqual(d.buildYearOptions(2026), [2026, 2030, 2031, 2032, 2033]);
  });
});

test('FIX 8: date proposte nei moduli: sempre nel futuro, mai un anno fisso', () => {
  assert.equal(typeof d.nextOccurrenceIso, 'function');
  assert.equal(typeof d.upcomingQuarterEnds, 'function');
  withClock(() => {
    assert.equal(d.nextOccurrenceIso(5, 31), '2032-05-31'); // il 31/05/2031 è già passato
    assert.equal(d.nextOccurrenceIso(12, 31), '2031-12-31');
    assert.deepEqual(d.upcomingQuarterEnds(3), [
      { label: 'Giugno 2031', date: '2031-06-30' },
      { label: 'Settembre 2031', date: '2031-09-30' },
      { label: 'Dicembre 2031', date: '2031-12-31' },
    ]);
  });
  assert.equal(d.addYearsIso('2028-02-29', 1), '2029-02-28');
});

// ---------------------------------------------------------------------------
// Documenti: nessun valore inventato
// ---------------------------------------------------------------------------

test('FIX 8: segnaposto ricevuta vuoti: nessun numero di ricevuta o anno inventato', () => {
  withClock(() => {
    const out = resolveDynamicTextPlaceholders('N. {{numero_ricevuta}} anno {{anno}} copertura {{assicurazione}}', {});
    assert.equal(out, 'N. - anno 2031 copertura -');
  });
});

test('FIX 8: modelli Excel vuoti con l\'anno attivo, non "_2027"', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fix8-'));
  const prev = process.cwd();
  process.chdir(dir);
  // xlsx 0.20.x (versione del progetto) richiede set_fs in Node; la 0.18.x non lo espone
  if (typeof (XLSX as any).set_fs === 'function') (XLSX as any).set_fs(fs);
  try {
    await (downloadEmptyExcelTemplate as any)('cassa', 'ASD Prova', 2031);
    const files = fs.readdirSync(dir);
    assert.deepEqual(files, ['Modello_Vuoto_Cassa_ASD_Prova_2031.xlsx']);
    const wb = XLSX.read(fs.readFileSync(path.join(dir, files[0])));
    assert.deepEqual(wb.SheetNames, ['Modello_Cassa_2031']);
  } finally {
    process.chdir(prev);
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

// ---------------------------------------------------------------------------
// Ente di affiliazione e prezzi: quelli dell'associazione, mai di Apuacamp
// ---------------------------------------------------------------------------

test('FIX 8: ricevuta tessera: copertura dell\'ente dell\'associazione', async () => {
  const a = await affiliation();
  assert.equal(typeof a.membershipReceiptSubtitle, 'function', 'serve src/utils/affiliation.ts');
  assert.equal(
    a.membershipReceiptSubtitle({ affiliation: 'Affiliata CSEN' }),
    'Iscrizione libro soci e copertura assicurativa CSEN'
  );
  // Apuacamp: il testo resta quello di prima
  assert.equal(
    a.membershipReceiptSubtitle({ affiliation: 'US ACLI (Ente di Promozione Sportiva riconosciuto dal CONI / RASD)' }, true),
    'Iscrizione annuale libro soci e copertura assicurativa US ACLI'
  );
  // Non affiliata o ente non indicato: nessun ente inventato
  assert.equal(a.membershipReceiptSubtitle({ affiliation: 'Associazione Autonoma / Non Affiliata' }), 'Iscrizione libro soci');
  assert.equal(
    a.membershipReceiptSubtitle({ affiliation: 'Ente di Promozione Sportiva riconosciuto dal CONI / RASD' }),
    'Iscrizione libro soci'
  );
  assert.equal(a.pendingCardNumberLabel({ affiliation: 'Affiliata UISP' }), 'In emissione UISP');
});

test('FIX 8: prezzo tessera dalla configurazione dell\'associazione (0 se non impostato)', async () => {
  const a = await affiliation();
  assert.equal(typeof a.membershipCardPrice, 'function');
  const profile = {
    cardTypes: [
      { id: 'Gold', label: 'Gold', defaultPrice: 18 },
      { id: 'Platinum', label: 'Platinum' },
    ],
  };
  assert.equal(a.membershipCardPrice(profile, 'Gold'), 18);
  assert.equal(a.membershipCardPrice(profile, 'Platinum'), 0);
  assert.equal(a.membershipCardPrice(profile, 'Inesistente'), 0);
});
