import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { renderToStaticMarkup } from 'react-dom/server';
import { ToastProvider, useToast, TOAST_DEFAULT_MS } from './Toast';

// Redesign tappa 1b — Messaggio temporaneo con "Annulla" (spec §7.4: circa 5 secondi).

function UsesToast() {
  useToast();
  return null;
}

describe('Toast', () => {
  it('durata predefinita 5 secondi', () => {
    assert.equal(TOAST_DEFAULT_MS, 5000);
  });

  it('useToast fuori da ToastProvider lancia un errore chiaro', () => {
    assert.throws(() => renderToStaticMarkup(<UsesToast />), /useToast deve stare dentro ToastProvider/);
  });

  it('il provider mostra la regione dei messaggi, vuota, già presente nella pagina', () => {
    const html = renderToStaticMarkup(
      <ToastProvider>
        <UsesToast />
      </ToastProvider>,
    );
    assert.match(html, /role="status"/);
    assert.match(html, /aria-live="polite"/);
  });
});
