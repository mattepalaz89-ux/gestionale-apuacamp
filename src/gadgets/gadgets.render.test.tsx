import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { renderToStaticMarkup } from 'react-dom/server';
import { GadgetItemForm } from './GadgetItemPanel';

// Pacchetto D-1 — articolo del catalogo gadget: nuovo, modifica, elimina.

const text = (html: string): string =>
  html
    .replace(/<[^>]*>/g, ' ')
    .replace(/&#x27;/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
const noop = () => {};
const item = {
  id: 'g1',
  name: 'Felpa',
  category: 'abbigliamento' as const,
  unitPrice: 30,
  variants: 'S, M, L',
  stockCount: 4,
};

describe('GadgetItemForm', () => {
  it('nuovo: valori iniziali, "Aggiungi l\'articolo", niente "Elimina"', () => {
    const html = renderToStaticMarkup(<GadgetItemForm onSubmit={noop} onCancel={noop} onDelete={noop} />);
    assert.match(html, /id="input-gadget-price"[^>]*value="15"/);
    assert.match(text(html), /Aggiungi l'articolo/);
    assert.doesNotMatch(text(html), /Elimina l'articolo/);
  });

  it('modifica: i dati dell\'articolo, "Salva le modifiche" ed "Elimina l\'articolo"', () => {
    const html = renderToStaticMarkup(<GadgetItemForm item={item} onSubmit={noop} onCancel={noop} onDelete={noop} />);
    assert.match(html, /id="input-gadget-name"[^>]*value="Felpa"/);
    assert.match(html, /id="input-gadget-stock"[^>]*value="4"/);
    assert.match(text(html), /Elimina l'articolo .* Salva le modifiche/);
    assert.match(text(html), /Gli ordini già fatti restano come sono/);
  });
});
