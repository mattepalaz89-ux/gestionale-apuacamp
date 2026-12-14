import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { PAGE_GUIDES } from './guides';
import { SECTIONS } from './sections';
import { t } from '../i18n';

// Redesign tappa 2b — Guida "?" nel formato "Cosa puoi fare qui" (spec §12): al massimo 5 righe,
// e ogni riga con un'azione apre un comando che la ricerca conosce.

describe('PAGE_GUIDES', () => {
  it('ogni guida ha da 1 a 5 righe', () => {
    for (const [section, items] of Object.entries(PAGE_GUIDES)) {
      assert.ok(items && items.length >= 1 && items.length <= 5, `${section}: ${items?.length} righe`);
    }
  });

  it('ogni azione usata compare tra le azioni di almeno una sezione', () => {
    const known = new Set(SECTIONS.flatMap((s) => s.actions.map((a) => a.intent)).filter(Boolean));
    for (const items of Object.values(PAGE_GUIDES)) {
      for (const item of items ?? []) {
        if (item.intent) assert.ok(known.has(item.intent), `azione sconosciuta: ${item.intent}`);
      }
    }
  });

  it('Eventi: 5 righe, le prime due aprono nuova iscrizione e nuovo evento', () => {
    const items = PAGE_GUIDES.eventi ?? [];
    assert.deepEqual(
      items.map((i) => t(i.textKey)),
      [
        "Aggiungi un iscritto all'evento",
        'Crea un nuovo evento',
        'Tocca un iscritto per vedere allergie, note e contatti',
        "Segna caparra e saldo pagati e registra l'incasso",
        'Chi compila il Modulo Google compare da solo tra gli iscritti; da Altro importi da Excel',
      ],
    );
    assert.deepEqual(
      items.map((i) => i.intent),
      ['new-booking', 'new-event', undefined, undefined, undefined],
    );
  });
});

describe('azioni di ricerca di Eventi', () => {
  const eventi = SECTIONS.find((s) => s.id === 'eventi');
  const action = (id: string) => eventi?.actions.find((a) => a.id === id);

  it('"Crea evento" apre il nuovo evento e si trova con "nuovo evento"', () => {
    assert.equal(action('nuovo-evento')?.intent, 'new-event');
    assert.ok(action('nuovo-evento')?.keywords.includes('nuovo evento'));
  });

  it('"Aggiungi iscritto" apre la nuova iscrizione', () => {
    const a = action('nuova-iscrizione');
    assert.ok(a);
    assert.equal(t(a.titleKey), 'Aggiungi iscritto');
    assert.equal(a.intent, 'new-booking');
    assert.ok(a.keywords.includes('nuova iscrizione'));
  });

  it('"Iscritti e bisogni speciali" resta un collegamento alla pagina', () => {
    assert.equal(action('iscrizioni')?.intent, undefined);
  });

  it('Cassa: 5 righe, le prime due registrano un incasso e una spesa (tappa 2b-2a)', () => {
    const items = PAGE_GUIDES.cassa ?? [];
    assert.deepEqual(
      items.map((i) => t(i.textKey)),
      [
        'Registra un incasso: importo, categoria, canale e causale',
        'Registra una spesa',
        'Dopo un incasso puoi emettere la ricevuta dal messaggio di conferma',
        'Importa o esporta i movimenti dal menu Altro',
        'Controlla i movimenti doppi dal menu Altro',
      ],
    );
    assert.deepEqual(
      items.map((i) => i.intent),
      ['new-transaction', 'new-expense', undefined, undefined, undefined],
    );
  });

  it('Tessere: la guida porta a "Da rinnovare" come "Rinnova tessera" della ricerca (tappa 2b-6a)', () => {
    const items = PAGE_GUIDES.tessere ?? [];
    assert.equal(items.length, 4);
    assert.deepEqual(
      items.map((i) => i.intent),
      [undefined, 'cards-to-renew', undefined, undefined],
    );
    const tessere = SECTIONS.find((s) => s.id === 'tessere');
    assert.equal(tessere?.actions.find((a) => a.id === 'rinnova')?.intent, 'cards-to-renew');
  });
});
