import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { renderToStaticMarkup } from 'react-dom/server';
import { Plus, X } from 'lucide-react';
import { Button, IconButton } from './Button';

// Redesign tappa 1b — Un solo pulsante per tutta l'app: quattro varianti,
// altezza minima toccabile, icona decorativa, stato di caricamento.

describe('Button', () => {
  it('type="button" per impostazione predefinita, submit se indicato', () => {
    assert.match(renderToStaticMarkup(<Button>Salva</Button>), /type="button"/);
    assert.match(renderToStaticMarkup(<Button type="submit">Salva</Button>), /type="submit"/);
  });

  it('primary: verde accento con testo chiaro; danger: rosso', () => {
    const primary = renderToStaticMarkup(<Button>Salva</Button>);
    assert.match(primary, /bg-primary/);
    assert.match(primary, /text-on-primary/);
    assert.match(primary, /min-h-11/);
    assert.match(renderToStaticMarkup(<Button variant="danger">Elimina</Button>), /bg-danger/);
  });

  it('sm: altezza minima 36 px', () => {
    assert.match(renderToStaticMarkup(<Button size="sm">Apri</Button>), /min-h-9/);
  });

  it('con icona: svg nascosto ai lettori di schermo e testo presente', () => {
    const html = renderToStaticMarkup(<Button icon={Plus}>Aggiungi socio</Button>);
    assert.match(html, /<svg[^>]*aria-hidden="true"/);
    assert.match(html, /Aggiungi socio/);
  });

  it('loading: disabilitato, aria-busy e icona che gira', () => {
    const html = renderToStaticMarkup(
      <Button loading icon={Plus}>
        Salva
      </Button>,
    );
    assert.match(html, /disabled=""/);
    assert.match(html, /aria-busy="true"/);
    assert.match(html, /animate-spin/);
    assert.doesNotMatch(html, /lucide-plus/);
  });
});

describe('IconButton', () => {
  it('etichetta accessibile e suggerimento uguali a label', () => {
    const html = renderToStaticMarkup(<IconButton icon={X} label="Chiudi" />);
    assert.match(html, /aria-label="Chiudi"/);
    assert.match(html, /title="Chiudi"/);
    assert.match(html, /type="button"/);
    assert.match(html, /<svg[^>]*aria-hidden="true"/);
    assert.match(html, /size-11/);
  });

  it('sm: 36 × 36', () => {
    assert.match(renderToStaticMarkup(<IconButton icon={X} label="Chiudi" size="sm" />), /size-9/);
  });
});
