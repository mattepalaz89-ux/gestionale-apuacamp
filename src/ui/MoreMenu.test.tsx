import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { renderToStaticMarkup } from 'react-dom/server';
import { MoreMenu } from './MoreMenu';

const items = [{ id: 'a', label: 'Azione', onSelect: () => {} }];

describe('MoreMenu', () => {
  it('di base mostra il testo "Altro"', () => {
    const html = renderToStaticMarkup(<MoreMenu items={items} />);
    assert.match(html, />Altro</);
  });
  it('iconOnly: pulsante a sola icona con il nome per esteso, piccolo con size="sm"', () => {
    const html = renderToStaticMarkup(<MoreMenu items={items} label="Altre azioni per Anna" iconOnly size="sm" />);
    assert.match(html, /aria-label="Altre azioni per Anna"/);
    assert.match(html, /aria-haspopup="menu"/);
    assert.match(html, /size-9/);
    assert.doesNotMatch(html, />Altre azioni per Anna</);
  });
});
