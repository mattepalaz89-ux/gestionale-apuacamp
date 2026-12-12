import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { MAX_SEARCH_RESULTS, normalizeForSearch, searchFunctions } from './search';

// Redesign tappa 2a — La ricerca trova pagine e azioni per titolo e parole chiave,
// senza badare a maiuscole e accenti. Non cerca dati (soci, movimenti).

describe('ricerca delle funzioni', () => {
  it('normalizza: minuscole, senza accenti, spazi compressi', () => {
    assert.equal(normalizeForSearch('  Attività  CASSA '), 'attivita cassa');
  });

  it('"cassa": prima la pagina Cassa', () => {
    const [first] = searchFunctions('cassa');
    assert.equal(first.kind, 'section');
    assert.equal(first.sectionId, 'cassa');
    assert.equal(first.title, 'Cassa');
  });

  it('maiuscole e accenti non contano', () => {
    assert.deepEqual(searchFunctions('ATTIVITA'), searchFunctions('attività'));
    assert.ok(searchFunctions('attivita').some((r) => r.sectionId === 'eventi'));
  });

  it('trova le azioni, con il loro comando', () => {
    const r = searchFunctions('incasso').find((x) => x.actionId === 'registra-incasso');
    assert.ok(r);
    assert.equal(r.kind, 'action');
    assert.equal(r.sectionId, 'cassa');
    assert.equal(r.intent, 'new-transaction');
    assert.equal(r.title, 'Registra incasso');
    assert.equal(r.sectionTitle, 'Cassa');
  });

  it('"canone": "Nuova spesa ricorrente" apre il modulo nella Cassa (redesign 2b-2d)', () => {
    const r = searchFunctions('canone').find((x) => x.actionId === 'spesa-ricorrente');
    assert.ok(r);
    assert.equal(r.sectionId, 'cassa');
    assert.equal(r.intent, 'new-recurring');
    assert.equal(r.title, 'Nuova spesa ricorrente');
  });

  it('"bilancio": "Esporta contabilità" di Andamento avvia l\'esportazione (redesign 2b-3)', () => {
    const r = searchFunctions('bilancio').find(
      (x) => x.sectionId === 'andamento' && x.actionId === 'esporta-contabilita',
    );
    assert.ok(r);
    assert.equal(r.intent, 'export-accounting');
    assert.equal(r.title, 'Esporta contabilità');
  });

  it('"risolti": "Avvisi risolti e rimandati" di Oggi apre l\'archivio (redesign 2b-4)', () => {
    const r = searchFunctions('risolti').find((x) => x.sectionId === 'oggi' && x.actionId === 'avvisi-risolti');
    assert.ok(r);
    assert.equal(r.intent, 'open-resolved-alerts');
    assert.equal(r.title, 'Avvisi risolti e rimandati');
  });

  it('Soci: "aggiungi socio", "modulo google" ed "esporta soci" aprono il comando (redesign 2b-5a)', () => {
    const add = searchFunctions('aggiungi socio').find((x) => x.sectionId === 'soci' && x.actionId === 'nuovo-socio');
    assert.equal(add?.intent, 'new-member');
    const form = searchFunctions('modulo google').find((x) => x.sectionId === 'soci' && x.actionId === 'modulo-google');
    assert.equal(form?.intent, 'open-members-form');
    const csv = searchFunctions('esporta soci').find((x) => x.sectionId === 'soci' && x.actionId === 'esporta-csv');
    assert.equal(csv?.intent, 'export-members');
    assert.equal(csv?.title, 'Esporta soci in CSV');
  });

  it('trova per parola chiave', () => {
    assert.ok(searchFunctions('730').some((r) => r.sectionId === 'ricevute'));
  });

  it('più parole: devono esserci tutte', () => {
    assert.ok(searchFunctions('ricevute email').some((r) => r.kind === 'section' && r.sectionId === 'ricevute-email'));
    assert.ok(!searchFunctions('cassa zzzz').length);
  });

  it(`"anno": trova "Cambia anno" e non supera ${MAX_SEARCH_RESULTS} risultati`, () => {
    const results = searchFunctions('anno');
    assert.ok(results.some((r) => r.actionId === 'cambia-anno' && r.intent === 'open-year-picker'));
    assert.ok(results.length <= MAX_SEARCH_RESULTS);
    assert.equal(MAX_SEARCH_RESULTS, 8);
  });

  it('il titolo che inizia con la ricerca viene prima di una parola chiave', () => {
    const results = searchFunctions('soci');
    assert.equal(results[0].sectionId, 'soci');
    assert.equal(results[0].kind, 'section');
  });

  it('ricerche vuote, senza risultati o con caratteri speciali', () => {
    assert.deepEqual(searchFunctions(''), []);
    assert.deepEqual(searchFunctions('   '), []);
    assert.deepEqual(searchFunctions('(+*'), []);
    assert.deepEqual(searchFunctions('zzzz'), []);
  });
});
