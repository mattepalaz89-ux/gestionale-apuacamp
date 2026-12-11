import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { renderToStaticMarkup } from 'react-dom/server';
import { INITIAL_ASSOCIATION_PROFILE } from '../data/initialData';
import { calculateCashTotals } from '../utils/finance';
import { CashNotices, type CashNoticesProps } from './CashNotices';
import { CashSummary } from './CashSummary';
import { FundPanel, type FundPanelProps } from './FundPanel';
import { fundFormFrom } from './fundForm';

// Redesign tappa 2b-2b — avvisi (CAS-11, 12, 13), saldi (CAS-14), "Fondo iniziale e conti" (CAS-15).

const text = (fragment: string): string =>
  fragment
    .replace(/<[^>]*>/g, ' ')
    .replace(/&#x27;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/\s+/g, ' ')
    .trim();
const labels = (html: string) => [...html.matchAll(/<label[^>]*>([\s\S]*?)<\/label>/g)].map((m) => text(m[1]));
const noop = () => {};
const profile = {
  ...INITIAL_ASSOCIATION_PROFILE,
  activeYear: 2027,
  initialFundPaypal: 0,
  customPaymentAccounts: [{ id: 'acc-1', name: 'Carta prepagata', initialBalance: 30 }],
};

const notices = (over: Partial<CashNoticesProps> = {}) =>
  renderToStaticMarkup(
    <CashNotices
      duplicateNames={[]}
      duplicateCount={0}
      onOpenDuplicates={noop}
      status={null}
      onDismissStatus={noop}
      realigned={null}
      onAcknowledgeRealigned={noop}
      {...over}
    />,
  );

describe('CashNotices', () => {
  it('niente da dire: niente nella pagina', () => {
    assert.equal(notices(), '');
  });

  it('duplicati: numero, al massimo tre nomi, pulsante "Controlla duplicati", id conservato', () => {
    const html = notices({ duplicateNames: ['Anna (20,00 €)', 'Bruno', 'Carla', 'Dario', 'Elena'], duplicateCount: 6 });
    assert.match(html, /id="cashflow-duplicate-alert-banner"/);
    assert.match(text(html), /6 possibili movimenti doppi/);
    assert.match(text(html), /entro 10 giorni: Anna \(20,00 €\), Bruno, Carla e altri 2\./);
    assert.match(html, /<button[^>]*>[\s\S]*?Controlla duplicati/);
    // Un pulsante dentro un riquadro role="button" non è accessibile: il riquadro non è più cliccabile.
    assert.doesNotMatch(html, /role="button"/);
  });

  it('un solo duplicato al singolare; senza la finestra dei duplicati nessun avviso', () => {
    assert.match(text(notices({ duplicateNames: ['Anna'], duplicateCount: 1 })), /1 possibile movimento doppio/);
    assert.equal(notices({ duplicateNames: ['Anna'], duplicateCount: 1, onOpenDuplicates: undefined }), '');
  });

  it('esito andato male: role="alert", link e "Chiudi il messaggio"', () => {
    const html = notices({
      status: {
        type: 'err',
        text: 'Errore nel foglio',
        linkUrl: 'https://drive.google.com/x',
        linkLabel: 'Vedi su Drive',
      },
    });
    assert.match(html, /role="alert"[\s\S]*Errore nel foglio/);
    assert.match(html, /href="https:\/\/drive.google.com\/x"[^>]*>[\s\S]*?Vedi su Drive/);
    assert.match(html, /aria-label="Chiudi il messaggio"/);
  });

  it('esito andato bene: role="status", link predefinito "Apri in Google Drive"', () => {
    const html = notices({ status: { type: 'ok', text: 'Fatto', linkUrl: 'https://drive.google.com/y' } });
    assert.match(html, /role="status"[\s\S]*Fatto/);
    assert.match(html, />Apri in Google Drive</);
  });

  it('fondo riallineato: importi e "Ho capito"', () => {
    const html = notices({ realigned: { from: 1000, to: 1100.5 } });
    assert.match(text(html), /riallineato alla somma dei conti: da 1000,00 € a 1100,50 €\./);
    assert.match(html, />Ho capito</);
  });
});

describe('CashSummary', () => {
  it('saldo attuale, fondo iniziale, entrate, uscite e ogni conto; un negativo in rosso col segno', () => {
    const totals = calculateCashTotals(
      [
        {
          id: 't1',
          date: '2027-01-10',
          category: 'Evento',
          method: 'Contanti',
          income: null,
          expense: 50,
          description: 'x',
        },
        {
          id: 't2',
          date: '2027-01-11',
          category: 'Evento',
          method: 'Bonifico',
          income: 200,
          expense: null,
          description: 'y',
        },
      ] as never,
      0,
      1000,
      20,
      { customPaymentAccounts: profile.customPaymentAccounts },
    );
    const html = renderToStaticMarkup(<CashSummary totals={totals} onEditFunds={noop} />);
    const plain = text(html).replace(/ /g, ' ');
    assert.match(plain, /Saldo attuale 1200,00 €/);
    assert.match(plain, /Fondo iniziale 1050,00 €/);
    assert.match(plain, /Entrate 200,00 €/);
    assert.match(plain, /Uscite 50,00 €/);
    assert.match(plain, /Banca 1200,00 €/);
    assert.match(plain, /PayPal 0,00 €/);
    assert.match(plain, /Carta prepagata 30,00 €/);
    assert.match(html, /text-danger[^"]*">-30,00/);
    assert.match(html, /id="btn-cashflow-open-funds"[^>]*>[\s\S]*?Fondo iniziale e conti/);
  });
});

const fundPanel = (over: Partial<FundPanelProps> = {}) =>
  renderToStaticMarkup(
    <FundPanel
      open
      year={2027}
      initial={fundFormFrom(1000, 100, profile)}
      closing={null}
      accountsInUse={new Set()}
      newAccountId={() => 'acc-new'}
      onSubmit={noop}
      onClose={noop}
      {...over}
    />,
  );

describe('FundPanel', () => {
  it('titolo con l’anno, i tre conti, gli altri conti con nome e fondo, il totale', () => {
    const html = fundPanel();
    assert.match(html, /<h2[^>]*>Fondo iniziale e conti 2027<\/h2>/);
    assert.deepEqual(labels(html), ['Banca (€)', 'PayPal (€)', 'Contanti (€)', 'Nome del conto', 'Fondo iniziale (€)']);
    assert.match(html, /value="1000"/);
    assert.match(html, /value="Carta prepagata"/);
    assert.match(html, /aria-label="Togli Carta prepagata"/);
    assert.match(html, />Aggiungi un conto</);
    assert.match(text(html).replace(/ /g, ' '), /Fondo iniziale totale: 1130,00 €/);
    assert.match(html, /type="submit"[^>]*>[\s\S]*?Salva fondo e conti/);
    assert.match(html, />Metti a zero banca, PayPal e contanti</);
  });

  it('"Usa i saldi finali" con l’id di oggi solo se c’è l’archivio dell’anno prima', () => {
    assert.doesNotMatch(fundPanel(), /btn-use-previous-year-closing/);
    const html = fundPanel({ closing: { year: 2026, bank: 1, cash: 2, paypal: 3, total: 1530 } });
    assert.match(html, /id="btn-use-previous-year-closing"[^>]*>[\s\S]*?Usa i saldi finali del 2026 \(1530,00/);
  });

  it('chiuso: niente modulo nella pagina', () => {
    assert.doesNotMatch(fundPanel({ open: false }), /<form/);
  });
});
