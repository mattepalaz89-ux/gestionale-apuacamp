import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { renderToStaticMarkup } from 'react-dom/server';
import { createDefaultAppState, type AppState } from '../utils/storage';
import { ToastProvider } from '../ui/Toast';
import { ImportExportSection } from './ImportExportSection';
import { ReceiptSettingsSection } from './ReceiptSettingsSection';

// Pacchetto D-6 — Impostazioni › Importa ed esporta e Ricevute ed email (redesign 2b-13d/e).

const text = (html: string): string =>
  html
    .replace(/<[^>]*>/g, ' ')
    .replace(/&#x27;/g, "'")
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&nbsp;| /g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
const noop = () => {};

const baseState = (): AppState => {
  const s = createDefaultAppState(2027);
  s.profile = { ...s.profile, name: 'ASD Prova' };
  return s;
};

const io = (over: Partial<Parameters<typeof ImportExportSection>[0]> = {}) =>
  renderToStaticMarkup(
    <ToastProvider>
      <ImportExportSection
        state={baseState()}
        googleUserEmail={null}
        onGoogleSignIn={noop}
        onChangeProfile={noop}
        onRestoreFromFile={noop}
        onImportFromSheet={noop}
        {...over}
      />
    </ToastProvider>,
  );

describe('ImportExportSection', () => {
  it('esportazioni: contabilità, cassa, soci e registro delle ricevute, con l’anno', () => {
    const html = io();
    for (const id of [
      'btn-export-accounting',
      'btn-export-cash-csv',
      'btn-export-members-csv',
      'btn-export-receipts',
    ]) {
      assert.ok(html.includes(`id="${id}"`), id);
    }
    assert.match(text(html), /Contabilità e ricevute sono quelle dell'anno 2027/);
  });

  it('i quattro modelli Excel vuoti, ognuno col suo pulsante legato al titolo', () => {
    const html = io();
    for (const type of ['soci', 'cassa', 'eventi', 'gadget']) {
      assert.ok(html.includes(`id="btn-template-${type}"`), type);
      assert.ok(html.includes(`aria-describedby="template-${type}-title"`), type);
    }
  });

  it('ripristino da file: un pulsante e il campo file nascosto, nessuna finestra «Sei sicuro?»', () => {
    const html = io();
    assert.ok(html.includes('id="btn-restore-json"'));
    assert.match(html, /id="input-restore-json"[^>]*accept="\.json,application\/json"/);
    assert.match(text(html), /prima ne salvo comunque una copia di sicurezza/);
  });

  it('senza Google: spiegazione e «Connetti Google Drive», niente pulsanti dei fogli', () => {
    const html = io();
    assert.match(text(html), /serve collegare Google Drive/);
    assert.match(text(html), /Connetti Google Drive/);
    assert.ok(!html.includes('btn-google-create-sheet'));
    assert.ok(!html.includes('btn-sheet-import'));
  });

  it('con Google: foglio con tutti i dati, copia su Drive, modulo e importazione da foglio', () => {
    const html = io({ googleUserEmail: 'segreteria@example.org' });
    for (const id of [
      'btn-google-create-sheet',
      'btn-google-save-backup',
      'btn-google-prepare-form',
      'select-sheet-target',
      'select-sheet-file',
      'input-sheet-link',
      'btn-sheet-import',
    ]) {
      assert.ok(html.includes(`id="${id}"`), id);
    }
    assert.match(text(html), /Nessun foglio creato dal gestionale/);
    assert.match(html, /aria-label="Aggiorna l&#x27;elenco dei fogli"/);
  });
});

const rs = (over: Partial<Parameters<typeof ReceiptSettingsSection>[0]> = {}) =>
  renderToStaticMarkup(
    <ToastProvider>
      <ReceiptSettingsSection
        profile={baseState().profile}
        members={[]}
        onChangeProfile={noop}
        onOpenSampleReceiptModal={noop}
        tabRequest={null}
        {...over}
      />
    </ToastProvider>,
  );

describe('ReceiptSettingsSection', () => {
  it('tre modelli del documento, quello in uso segnato', () => {
    const html = rs();
    for (const id of ['standard', 'minimalist', 'official']) {
      assert.match(html, new RegExp(`id="btn-layout-template-${id}"`), id);
    }
    assert.equal((html.match(/id="btn-layout-template-[a-z]+" type="button" aria-pressed="true"/g) ?? []).length, 1);
    assert.match(html, /id="btn-layout-template-standard" type="button" aria-pressed="true"/);
    assert.match(text(html), /In uso/);
  });

  it('cinque schede; si parte da Testi, con la barra di salvataggio disattivata', () => {
    const html = rs();
    for (const key of ['texts', 'fields', 'stamp', 'email', 'discounts']) {
      assert.ok(html.includes(`id="tab-receipt-${key}"`), key);
    }
    assert.match(html, /id="tab-receipt-texts"[^>]*aria-selected="true"/);
    assert.match(html, /<button type="button" disabled=""[^>]*id="btn-receipt-save"/);
    assert.match(text(html), /Tutte le modifiche sono salvate/);
    assert.ok(html.includes('id="input-receipt-title-receipt"'));
  });

  it('anteprima con i dati di esempio, PDF di prova e finestra di emissione', () => {
    const html = rs();
    assert.ok(html.includes('id="receipt-live-pdf-sheet"'));
    assert.match(text(html), /Marco Rossi/);
    assert.ok(html.includes('id="btn-receipt-sample-pdf"'));
    assert.ok(html.includes('id="btn-receipt-sample-modal"'));
    assert.match(html, /id="btn-preview-ricevuta"[^>]*aria-pressed="true"/);
  });

  it('niente «Sei sicuro?»: i ripristini stanno nel menu Altre azioni', () => {
    const html = rs();
    assert.match(text(html), /Altre azioni per ricevute ed email/);
    assert.doesNotMatch(text(html), /Sei sicuro/);
  });
});
