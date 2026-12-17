import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { renderToStaticMarkup } from 'react-dom/server';
import { SystemNotices, type SystemNoticesProps } from './SystemNotices';

const noop = () => {};
const base: SystemNoticesProps = {
  localDbWriteFailed: false,
  googleConnected: true,
  remoteNotice: null,
  onCloseRemoteNotice: noop,
  authExpired: false,
  onReconnect: noop,
  duplicates: null,
  onOpenDuplicates: noop,
};

describe('SystemNotices', () => {
  it('niente da dire: niente', () => {
    assert.equal(renderToStaticMarkup(<SystemNotices {...base} />), '');
  });
  it('doppi in cassa: id conservato, conteggio, nomi e pulsante', () => {
    const html = renderToStaticMarkup(
      <SystemNotices {...base} duplicates={{ extra: 2, examples: ['Mario Rossi 130,00 €', 'Anna Bianchi 50,00 €'] }} />,
    );
    assert.match(html, /id="global-duplicate-alert-banner"/);
    assert.match(html, /2 movimenti di cassa forse registrati due volte/);
    assert.match(html, /Mario Rossi 130,00 €, Anna Bianchi 50,00 €/);
    assert.match(html, />Controlla i doppi</);
  });
  it('browser che non salva: testo diverso con e senza Google Drive', () => {
    assert.match(renderToStaticMarkup(<SystemNotices {...base} localDbWriteFailed />), /vengono salvate solo su Google Drive/);
    assert.match(
      renderToStaticMarkup(<SystemNotices {...base} localDbWriteFailed googleConnected={false} />),
      /scarica una copia prima di chiudere/,
    );
  });
  it('accesso scaduto e avviso dall\'altro dispositivo', () => {
    const html = renderToStaticMarkup(<SystemNotices {...base} authExpired remoteNotice="Dati aggiornati" />);
    assert.match(html, /data-testid="remote-updated-notice"/);
    assert.match(html, /Google ha chiuso l&#x27;accesso/);
    assert.match(html, />Accedi di nuovo</);
  });
});
