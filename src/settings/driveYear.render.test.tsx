import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { renderToStaticMarkup } from 'react-dom/server';
import type { ArchivedFiscalYear, Member } from '../types';
import { createDefaultAppState, type AppState } from '../utils/storage';
import { ToastProvider } from '../ui/Toast';
import { DriveSection } from './DriveSection';
import { YearArchiveSection } from './YearArchiveSection';
import { CloseYearPanel } from './CloseYearPanel';

// Pacchetto D-5 — Impostazioni › Drive e backup e Anno e archivio (redesign 2b-13b/c).

const text = (html: string): string =>
  html
    .replace(/<[^>]*>/g, ' ')
    .replace(/&#x27;/g, "'")
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&nbsp;| /g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
const noop = () => {};

const baseState = (): AppState => {
  const s = createDefaultAppState(2027);
  s.profile = { ...s.profile, name: 'ASD Prova' };
  s.members = [
    { id: 'a', childName: 'A', cardValidityType: 'solare', expiryDate: '31/12/2027' } as Member,
    { id: 'b', childName: 'B', cardValidityType: 'tessera_365', expiryDate: '10/09/2028' } as Member,
  ];
  return s;
};

const drive = (over: Partial<Parameters<typeof DriveSection>[0]> = {}) =>
  renderToStaticMarkup(
    <ToastProvider>
      <DriveSection
        state={baseState()}
        googleUserEmail={null}
        onGoogleSignIn={noop}
        onGoogleLogout={noop}
        onReloadFromDrive={noop}
        onChangeProfile={noop}
        onRestore={noop}
        localFileName={null}
        lastLocalSavedAt={null}
        onConnectLocalFile={noop}
        onSaveLocalFile={noop}
        {...over}
      />
    </ToastProvider>,
  );

describe('DriveSection', () => {
  it('senza accesso: invito a connettere Drive, niente pulsanti dei punti di ripristino', () => {
    const html = drive();
    assert.match(text(html), /Connetti Google Drive/);
    assert.match(text(html), /Fai l'accesso a Google Drive per vedere e creare i punti di ripristino/);
    assert.ok(!html.includes('btn-drive-create-point'));
    assert.ok(!html.includes('btn-drive-logout'));
  });

  it('con accesso: chi è connesso, Ricarica, cartelle, crea punto, disconnetti', () => {
    const state = baseState();
    state.profile = { ...state.profile, driveRootFolderUrl: 'https://drive.example/root' };
    const html = drive({ googleUserEmail: 'segreteria@example.org', state });
    assert.match(text(html), /Connesso come segreteria@example\.org/);
    for (const id of ['btn-drive-reload', 'btn-drive-folders', 'btn-drive-create-point', 'btn-drive-logout']) {
      assert.ok(html.includes(`id="${id}"`), id);
    }
    assert.match(html, /href="https:\/\/drive\.example\/root"/);
  });

  it('elenca le 7 cartelle con una descrizione senza nomi di enti', () => {
    const html = drive();
    const folders = html.match(/<ul[^>]*data-testid="drive-folders"[\s\S]*?<\/ul>/)?.[0] ?? '';
    assert.equal((folders.match(/<li/g) || []).length, 7);
    assert.match(text(folders), /01_Anagrafica_Soci_e_Tessere/);
    assert.ok(!/ACLI|UISP|CSEN/.test(folders));
  });

  it('copia sul computer: numeri veri e file collegato con l’ora del salvataggio', () => {
    const html = drive({ localFileName: 'dati.json', lastLocalSavedAt: '14:30' });
    assert.match(text(html), /soci \(2\), movimenti \(0\)/);
    assert.match(text(html), /File collegato: dati\.json, salvato alle 14:30/);
    for (const id of ['btn-backup-download', 'btn-backup-connect-local-file', 'btn-backup-save-local-file']) {
      assert.ok(html.includes(`id="${id}"`), id);
    }
  });

  it('E-1: cartelle, elenco dei punti e file del computer stanno in sezioni chiuse che si aprono', () => {
    const html = drive({ googleUserEmail: 'segreteria@example.org' });
    for (const title of [
      'Come sono ordinati i file su Drive',
      'Torna a un punto di ripristino',
      'Lavorare su un file del computer',
    ]) {
      const button = html.match(
        new RegExp(`<button[^>]*aria-expanded="false"[^>]*>(?:(?!</button>)[\\s\\S])*${title}`),
      );
      assert.ok(button, title);
    }
    // Il contenuto c'è ma è nascosto finché non si apre.
    assert.match(html, /<div[^>]*hidden=""[^>]*>(?:(?!<\/section>)[\s\S])*data-testid="drive-folders"/);
    assert.match(text(html), /«Ripristina» sostituisce tutti i dati del gestionale con quelli del punto scelto/);
  });

  it('E-1: senza cartelle preparate il pulsante «Prepara le cartelle» è in vista; con un file collegato la sua sezione è aperta', () => {
    const html = drive({ googleUserEmail: 'segreteria@example.org', localFileName: 'dati.json' });
    assert.match(html, /<div class="flex flex-wrap gap-2">(?:(?!<\/div>)[\s\S])*id="btn-drive-folders"/);
    assert.match(
      html,
      /<button[^>]*aria-expanded="true"[^>]*>(?:(?!<\/button>)[\s\S])*Lavorare su un file del computer/,
    );
  });

  it('nessun riquadro di stato con la crocetta: i messaggi sono avvisi', () => {
    assert.ok(!drive({ googleUserEmail: 'x@example.org' }).includes('✕'));
  });
});

const archive = (year: number, over: Partial<ArchivedFiscalYear> = {}): ArchivedFiscalYear =>
  ({
    id: 'arch-' + year,
    year,
    archivedAt: `${year + 1}-01-02`,
    summary: {
      initialFund: 0,
      totalIncome: 500,
      totalExpense: 200,
      netBalance: 300,
      finalTotalBalance: 300,
      finalBankBalance: 300,
      finalCashBalance: 0,
      membersCount: 40,
      eventsCount: 3,
      bookingsCount: 12,
    },
    transactions: [],
    events: [],
    bookings: [],
    gadgetOrders: [],
    membersSnapshot: [],
    ...over,
  }) as ArchivedFiscalYear;

const year = (state: AppState, googleUserEmail: string | null = null) =>
  renderToStaticMarkup(
    <ToastProvider>
      <YearArchiveSection
        state={state}
        googleUserEmail={googleUserEmail}
        onArchiveFiscalYear={async () => null}
        onUpdateArchivedYear={noop}
        onAnonymize={() => ({ count: 0 })}
        onChangeProfile={noop}
        onOpenYearPicker={noop}
        closeYearRequest={null}
      />
    </ToastProvider>,
  );

describe('YearArchiveSection', () => {
  it('anno in corso: riepilogo, Chiudi l’anno, Cambia l’anno, contabilità', () => {
    const html = year(baseState());
    const s = text(html);
    assert.match(s, /Anno 2027 in corso/);
    assert.match(s, /Soci in anagrafica 2 Restano tutti nel nuovo anno/);
    assert.match(s, /Tessere che scadono 1 Tessere 365 ancora valide: 1/);
    assert.match(s, /Chiudi l'anno 2027…/);
    for (const id of ['btn-year-close-open', 'btn-year-change', 'btn-year-export']) {
      assert.ok(html.includes(`id="${id}"`), id);
    }
    assert.ok(!html.includes('btn-quick-year-'), 'l’anno si cambia solo dal menu dell’anno');
  });

  it('senza anni archiviati: stato vuoto e nessun «Anonimizza ora»', () => {
    const html = year(baseState());
    assert.match(text(html), /Nessun anno archiviato/);
    assert.ok(!html.includes('btn-archive-anonymize'));
  });

  it('anni archiviati: il più recente prima, data 02/01/2027, saldo e badge', () => {
    const state = baseState();
    state.archivedYears = [archive(2025), archive(2026, { driveFileId: 'f1', isLightSummaryOnly: true })];
    const s = text(year(state, 'x@example.org'));
    assert.match(s, /Anni archiviati \(2\)/);
    assert.ok(s.indexOf('Anno 2026') < s.indexOf('Anno 2025'));
    assert.match(s, /Archiviato il 02\/01\/2027/);
    assert.match(s, /Su Google Drive/);
    assert.match(s, /Solo riepilogo: dettagli su Drive/);
    assert.match(s, /Soci: 40 · Eventi: 3/);
  });

  it('la conservazione dei dati sanitari mostra la scelta salvata', () => {
    const state = baseState();
    state.profile = { ...state.profile, archiveHealthDataRetentionYears: 2 };
    state.archivedYears = [archive(2026)];
    const html = year(state);
    assert.match(html, /<option value="2" selected="">Anonimizza dopo 2 anni<\/option>/);
    assert.ok(html.includes('id="btn-archive-anonymize"'));
  });
});

describe('CloseYearPanel', () => {
  it('spiega cosa succede con i numeri veri e propone l’anno dopo', () => {
    const html = renderToStaticMarkup(
      <CloseYearPanel state={baseState()} googleUserEmail="x@example.org" onConfirm={noop} onCancel={noop} />,
    );
    const s = text(html);
    assert.match(s, /Movimenti del 2027 \(0\), iscrizioni, ordini e ricevute dell'anno vanno nell'archivio/);
    assert.match(s, /diventa il fondo iniziale del 2028/);
    assert.match(
      s,
      /Tutti i soci \(2\) restano in anagrafica\. Tessere che scadono e vanno rinnovate: 1\. Tessere 365 che restano valide: 1\./,
    );
    assert.match(s, /06_Archivio_Annualita_Storiche/);
    assert.match(html, /id="input-archive-target-year"[^>]*value="2028"/);
    assert.match(s, /Chiudi il 2027 e passa al 2028/);
  });

  it('senza accesso Google non promette il salvataggio su Drive', () => {
    const html = renderToStaticMarkup(
      <CloseYearPanel state={baseState()} googleUserEmail={null} onConfirm={noop} onCancel={noop} />,
    );
    assert.ok(!text(html).includes('06_Archivio_Annualita_Storiche'));
  });
});
