import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { renderToStaticMarkup } from 'react-dom/server';
import { ToastCard, ToastProvider, useToast, TOAST_DEFAULT_MS } from './Toast';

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

  it('con "action" il messaggio ha un secondo pulsante accanto ad "Annulla" (tappa 2b-2a)', () => {
    const html = renderToStaticMarkup(
      <ToastCard
        toast={{ message: 'Incasso di 20,50 € registrato', undo: () => {}, action: { label: 'Emetti ricevuta', onSelect: () => {} } }}
        onUndo={() => {}}
        onAction={() => {}}
      />,
    );
    assert.match(html, /Incasso di 20,50 € registrato/);
    assert.match(html, />Annulla</);
    assert.match(html, />Emetti ricevuta</);
  });

  it('senza "action" nessun secondo pulsante', () => {
    const html = renderToStaticMarkup(<ToastCard toast={{ message: 'Fatto' }} onUndo={() => {}} onAction={() => {}} />);
    assert.doesNotMatch(html, /<button/);
  });
});
