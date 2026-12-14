import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { emptyGadgetItemForm, gadgetItemFormFor, validateGadgetItemForm } from './gadgetItemForm';

describe('gadgetItemForm', () => {
  it('valori iniziali come prima', () => {
    assert.deepEqual(emptyGadgetItemForm(), {
      name: '',
      category: 'abbigliamento',
      unitPrice: '15',
      variants: 'Taglie: 6-8, 9-11, 12-14, S, M, L',
      stockCount: '25',
    });
  });

  it("modifica: i dati dell'articolo tornano uguali dopo il salvataggio", () => {
    const item = {
      id: 'g1',
      name: 'Maglietta',
      category: 'accessori' as const,
      unitPrice: 12.5,
      variants: 'Unica',
      stockCount: 3,
    };
    const v = gadgetItemFormFor(item);
    assert.deepEqual(v, {
      name: 'Maglietta',
      category: 'accessori',
      unitPrice: '12,50',
      variants: 'Unica',
      stockCount: '3',
    });
    const { id: _id, ...rest } = item;
    assert.deepEqual(validateGadgetItemForm(v), { item: rest, errors: {} });
  });

  it('prezzo con la virgola e spazi tolti', () => {
    const r = validateGadgetItemForm({
      ...emptyGadgetItemForm(),
      name: '  Borraccia ',
      unitPrice: '7,5',
      stockCount: '0',
    });
    assert.equal(r.item?.name, 'Borraccia');
    assert.equal(r.item?.unitPrice, 7.5);
    assert.equal(r.item?.stockCount, 0);
  });

  it('nome vuoto, prezzo negativo o illeggibile, giacenza non intera: errori e nessun articolo', () => {
    const r = validateGadgetItemForm({ ...emptyGadgetItemForm(), name: ' ', unitPrice: '-1', stockCount: '2,5' });
    assert.equal(r.item, undefined);
    assert.deepEqual(r.errors, {
      name: 'gadgets.item.nameError',
      unitPrice: 'gadgets.item.priceError',
      stockCount: 'gadgets.item.stockError',
    });
    assert.equal(
      validateGadgetItemForm({ ...emptyGadgetItemForm(), name: 'X', unitPrice: 'abc' }).errors.unitPrice,
      'gadgets.item.priceError',
    );
  });
});
