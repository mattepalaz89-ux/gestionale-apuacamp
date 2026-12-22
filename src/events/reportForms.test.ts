import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { COST_CATEGORIES, reserveToSave, validateCost, type CostInput } from './reportForms';
import { t } from '../i18n';

// Redesign tappa 2b-1d — controlli dei moduli del report economico.

const cost = (over: Partial<CostInput> = {}): CostInput => ({
  description: 'Cambusa', amount: '45,50', category: 'Evento', method: 'Bonifico', date: '2027-05-01', ...over,
});

describe('validateCost', () => {
  it('accetta importi con la virgola e con il simbolo', () => {
    assert.deepEqual(validateCost(cost()), {});
    assert.deepEqual(validateCost(cost({ amount: '€ 12' })), {});
    assert.deepEqual(validateCost(cost({ amount: '1.234,56' })), {});
  });

  for (const amount of ['', '0', '-5', 'abc']) {
    it(`importo "${amount}" → errore dell'importo`, () => {
      assert.deepEqual(Object.keys(validateCost(cost({ amount }))), ['amount']);
    });
  }

  it('descrizione di soli spazi → errore della descrizione, con un testo vero', () => {
    const errors = validateCost(cost({ description: '   ' }));
    assert.deepEqual(Object.keys(errors), ['description']);
    assert.equal(t(errors.description!), 'Scrivi una descrizione del costo.');
  });

  it("il testo dell'errore dell'importo", () => {
    assert.equal(t(validateCost(cost({ amount: '' })).amount!), 'Inserisci un importo maggiore di zero.');
  });
});

describe('voci dei menu a tendina', () => {
  it('le categorie dei costi sono quelle di oggi', () => {
    assert.deepEqual(
      COST_CATEGORIES.map((c) => c.value),
      ['Evento', 'SummerCamp', 'Selva', 'Servizi esterni', 'Acquisto Strumenti', 'Altro'],
    );
    assert.equal(t(COST_CATEGORIES[4].label), 'Materiali');
  });
});

describe('reserveToSave (fondo cassa, scelta 20)', () => {
  it('entrare e uscire dal campo vuoto senza scrivere non salva nulla', () => {
    assert.equal(reserveToSave('', undefined), null);
    assert.equal(reserveToSave('  ', undefined), null);
  });
  it('lo stesso valore di prima non salva di nuovo', () => {
    assert.equal(reserveToSave('20', 20), null);
    assert.equal(reserveToSave('12,50', 12.5), null);
  });
  it('un valore nuovo si salva: virgola, vuoto = 0, negativo = 0', () => {
    assert.equal(reserveToSave('12,50', undefined), 12.5);
    assert.equal(reserveToSave('', 20), 0);
    assert.equal(reserveToSave('-5', 20), 0);
  });
  it('un testo senza cifre non salva', () => {
    assert.equal(reserveToSave('abc', 20), null);
  });
});
