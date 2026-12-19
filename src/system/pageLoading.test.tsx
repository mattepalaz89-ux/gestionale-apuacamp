import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { renderToStaticMarkup } from 'react-dom/server';
import { isChunkLoadError, lazyPage, preloadPages } from './lazyPage';
import { PageErrorBoundary, PageErrorMessage } from './PageErrorBoundary';

describe('isChunkLoadError', () => {
  it('riconosce i file della pagina che non si scaricano (Chrome, Firefox, Safari, CSS)', () => {
    for (const message of [
      'Failed to fetch dynamically imported module: https://x.netlify.app/assets/CashFlowView-abc.js',
      'error loading dynamically imported module: https://x/assets/a.js',
      'Importing a module script failed.',
      'Unable to preload CSS for /assets/index-1.css',
      "Failed to load module script: Expected a JavaScript-or-Wasm module script but the server responded with a MIME type of 'text/html'",
    ]) {
      assert.equal(isChunkLoadError(new TypeError(message)), true, message);
    }
  });
  it('gli altri errori no', () => {
    assert.equal(isChunkLoadError(new Error("Cannot read properties of undefined (reading 'map')")), false);
    assert.equal(isChunkLoadError(null), false);
    assert.equal(isChunkLoadError('stringa'), false);
  });
});

describe('preloadPages', () => {
  it('scarica ogni pagina una volta e va avanti anche se una non riesce', async () => {
    const calls: string[] = [];
    lazyPage(() => {
      calls.push('a');
      return Promise.reject(new TypeError('Failed to fetch dynamically imported module'));
    });
    lazyPage(() => {
      calls.push('b');
      return Promise.resolve({ default: () => null });
    });
    await preloadPages();
    assert.deepEqual(calls, ['a', 'b']);
  });
});

describe('PageErrorBoundary', () => {
  it("dopo un errore dei file della pagina dice che c'è una versione nuova", () => {
    const state = PageErrorBoundary.getDerivedStateFromError(
      new TypeError('Failed to fetch dynamically imported module'),
    );
    assert.deepEqual(state, { kind: 'newVersion' });
    const html = renderToStaticMarkup(<PageErrorMessage kind="newVersion" onReload={() => {}} />);
    assert.match(html, /role="alert"/);
    assert.match(html, /C&#x27;è una versione nuova del gestionale/);
    assert.match(html, />Ricarica la pagina</);
  });
  it('altri errori: messaggio generale, dati al sicuro', () => {
    assert.deepEqual(PageErrorBoundary.getDerivedStateFromError(new Error('boom')), { kind: 'error' });
    const html = renderToStaticMarkup(<PageErrorMessage kind="error" onReload={() => {}} />);
    assert.match(html, /Questa pagina non si è aperta/);
    assert.match(html, /I dati sono al sicuro/);
  });
  it('senza errori mostra la pagina', () => {
    const html = renderToStaticMarkup(
      <PageErrorBoundary resetKey="cassa" onReload={() => {}}>
        <p>Cassa</p>
      </PageErrorBoundary>,
    );
    assert.equal(html, '<p>Cassa</p>');
  });
});
