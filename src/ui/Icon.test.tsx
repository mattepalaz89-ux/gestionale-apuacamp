import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { renderToStaticMarkup } from 'react-dom/server';
import { Check } from 'lucide-react';
import { Icon } from './Icon';

// Redesign tappa 1a — Tutte le icone passano da Icon: due dimensioni, un tratto,
// colore ereditato e nascoste ai lettori di schermo se non hanno un'etichetta.

describe('Icon', () => {
  it('predefinita: 16 px, tratto 1.75, nascosta ai lettori di schermo', () => {
    const html = renderToStaticMarkup(<Icon icon={Check} />);
    assert.match(html, /width="16"/);
    assert.match(html, /height="16"/);
    assert.match(html, /stroke-width="1.75"/);
    assert.match(html, /aria-hidden="true"/);
    assert.match(html, /focusable="false"/);
    assert.match(html, /shrink-0/);
  });

  it('md: 20 px', () => {
    const html = renderToStaticMarkup(<Icon icon={Check} size="md" />);
    assert.match(html, /width="20"/);
    assert.match(html, /height="20"/);
  });

  it('con etichetta: role img e aria-label, non nascosta', () => {
    const html = renderToStaticMarkup(<Icon icon={Check} label="Pagata" />);
    assert.match(html, /role="img"/);
    assert.match(html, /aria-label="Pagata"/);
    assert.doesNotMatch(html, /aria-hidden/);
  });

  it('tono danger: classe text-danger; senza tono nessuna classe di colore', () => {
    assert.match(renderToStaticMarkup(<Icon icon={Check} tone="danger" />), /text-danger/);
    assert.doesNotMatch(renderToStaticMarkup(<Icon icon={Check} />), /text-/);
  });
});
