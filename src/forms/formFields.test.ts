import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { GoogleFormFieldConfig } from '../types';
import {
  activeCount,
  addSuggested,
  moveField,
  newCustomField,
  parseOptions,
  patchField,
  removeField,
  restoreField,
  visibleFields,
} from './formFields';

const field = (id: string, over: Partial<GoogleFormFieldConfig> = {}): GoogleFormFieldConfig => ({
  id,
  title: `Domanda ${id}`,
  questionType: 'short_text',
  required: false,
  isStandardForAllForms: false,
  applicableAreas: ['tesseramento'],
  enabledByDefault: true,
  ...over,
});
const list = [
  field('a', { isStandardForAllForms: true }),
  field('b', { applicableAreas: ['evento'] }),
  field('c', { enabledByDefault: false }),
];

describe('domande visibili e attive', () => {
  it('per tipo di modulo: quelle standard più quelle del tipo', () => {
    assert.deepEqual(
      visibleFields(list, 'evento').map((f) => f.id),
      ['a', 'b'],
    );
    assert.deepEqual(
      visibleFields(list, 'tesseramento').map((f) => f.id),
      ['a', 'c'],
    );
  });
  it('attive: senza quelle escluse', () => {
    assert.equal(activeCount(list, 'tesseramento'), 1);
  });
});

describe("modifiche all'elenco", () => {
  it('sposta su e giù; oltre il bordo resta uguale', () => {
    assert.deepEqual(
      moveField(list, 'b', 'up').map((f) => f.id),
      ['b', 'a', 'c'],
    );
    assert.deepEqual(
      moveField(list, 'c', 'down').map((f) => f.id),
      ['a', 'b', 'c'],
    );
    assert.deepEqual(
      moveField(list, 'a', 'up').map((f) => f.id),
      ['a', 'b', 'c'],
    );
  });
  it('togli e cambia una domanda', () => {
    assert.deepEqual(
      removeField(list, 'b').map((f) => f.id),
      ['a', 'c'],
    );
    assert.equal(patchField(list, 'c', { required: true })[2].required, true);
    assert.equal(list[2].required, false);
  });
});

describe('nuove domande', () => {
  it('opzioni separate da virgola, senza vuoti', () => {
    assert.deepEqual(parseOptions(' Sì, No ,, Altro '), ['Sì', 'No', 'Altro']);
  });
  it('domanda personalizzata: opzioni solo per scelta multipla e caselle', () => {
    const radio = newCustomField(
      { title: ' Taglia ', description: '', type: 'radio', options: 'S, M', required: true, standard: false },
      'evento',
      'x1',
    );
    assert.deepEqual(
      [radio.title, radio.options, radio.applicableAreas, radio.description],
      ['Taglia', ['S', 'M'], ['evento'], undefined],
    );
    const text = newCustomField(
      { title: 'Note', description: 'd', type: 'paragraph', options: 'S, M', required: false, standard: true },
      'evento',
      'x2',
    );
    assert.equal(text.options, undefined);
    assert.deepEqual(text.applicableAreas, ['tesseramento', 'evento', 'gadget']);
    assert.equal(text.mapsTo, 'notesConditions');
  });
  it('suggerita già presente (stesso titolo): non si aggiunge', () => {
    const tpl = { ...field('z'), title: ' domanda A ' };
    const { id: _id, ...rest } = tpl;
    const res = addSuggested(list, rest, 'new');
    assert.equal(res.added, false);
    assert.equal(res.fields, list);
    const ok = addSuggested(list, { ...rest, title: 'Nuova' }, 'new');
    assert.deepEqual([ok.added, ok.fields.length, ok.fields[3].id], [true, 4, 'new']);
  });
});

describe('restoreField («Annulla» di «Togli», D-9)', () => {
  const abc = [field('a'), field('b'), field('c')];

  it('rimette la domanda tolta al suo posto', () => {
    const after = removeField(abc, 'b');
    assert.deepEqual(
      restoreField(after, abc, 'b').map((f) => f.id),
      ['a', 'b', 'c'],
    );
  });

  it('lascia le modifiche fatte nel frattempo da altri', () => {
    const latest = [field('a', { title: 'Cambiata altrove' }), field('c'), field('d')];
    const restored = restoreField(latest, abc, 'b');
    assert.deepEqual(
      restored.map((f) => f.id),
      ['a', 'b', 'c', 'd'],
    );
    assert.equal(restored[0].title, 'Cambiata altrove');
  });

  it('la domanda prima è sparita: torna dopo la precedente ancora presente, o in cima', () => {
    assert.deepEqual(
      restoreField([field('c')], abc, 'b').map((f) => f.id),
      ['b', 'c'],
    );
  });

  it('già presente: elenco invariato', () => {
    assert.deepEqual(restoreField(abc, abc, 'b'), abc);
  });
});
