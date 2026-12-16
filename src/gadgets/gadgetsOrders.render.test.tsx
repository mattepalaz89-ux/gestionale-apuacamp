import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { renderToStaticMarkup } from 'react-dom/server';
import type { AssociationProfile, GadgetItem, GadgetOrder } from '../types';
import { ToastProvider } from '../ui/Toast';
import { GadgetOrderForm } from './GadgetOrderForm';
import { GadgetOrdersList, type GadgetOrdersListHandlers } from './GadgetOrdersList';
import { GadgetsSection } from './GadgetsSection';
import { emptyOrderForm } from './gadgetsPage';

// Pacchetto D-4 — pagina Gadget e ordini (redesign 2b-12): elenco, modulo del nuovo ordine, pagina intera.

const text = (html: string): string =>
  html
    .replace(/<[^>]*>/g, ' ')
    .replace(/&#x27;/g, "'")
    .replace(/&amp;/g, '&')
    .replace(/&nbsp;| /g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
const noop = () => {};

const gadget: GadgetItem = {
  id: 'g1',
  name: 'Maglietta',
  category: 'abbigliamento',
  unitPrice: 15,
  variants: 'S, M, L',
  stockCount: 12,
};

const order = (over: Partial<GadgetOrder> = {}): GadgetOrder => ({
  id: 'o1',
  date: '2027-05-15',
  childName: 'Luca Rossi',
  parentName: 'Anna Rossi',
  parentEmail: 'anna@example.org',
  parentPhone: '333',
  gadgetId: 'g1',
  gadgetName: 'Maglietta',
  variant: 'M',
  quantity: 2,
  unitPrice: 15,
  totalPrice: 30,
  isPaid: true,
  isDelivered: false,
  paymentMethod: 'Bonifico',
  confirmationEmailSent: false,
  notes: '',
  ...over,
});

const handlers = (over: Partial<GadgetOrdersListHandlers> = {}): GadgetOrdersListHandlers => ({
  onToggle: noop,
  onReceipt: noop,
  onEmail: noop,
  onDelete: noop,
  ...over,
});

const counts = { ALL: 1, EMAIL_PENDING: 1, UNPAID: 0, UNDELIVERED: 1 };

const list = (orders: GadgetOrder[], allCount: number, h = handlers()) =>
  renderToStaticMarkup(
    <GadgetOrdersList
      orders={orders}
      allCount={allCount}
      counts={counts}
      filter="ALL"
      onFilter={noop}
      query=""
      onQuery={noop}
      emailLink={(o) => `mailto:${o.parentEmail}?subject=Ordine`}
      h={h}
    />,
  );

describe('GadgetOrdersList', () => {
  it('riga: nome, data 15/05/2027, articolo, totale, caselle col loro stato', () => {
    const html = list([order()], 1);
    const tx = text(html);
    assert.match(tx, /Luca Rossi 15\/05\/2027/);
    assert.match(tx, /Anna Rossi · anna@example\.org/);
    assert.match(tx, /Maglietta · M · 2 pz/);
    assert.match(tx, /30,00 €/);
    assert.match(html, /id="check-gadget-paid-o1"[^>]*checked=""/);
    assert.doesNotMatch(html, /id="check-gadget-delivered-o1"[^>]*checked=""/);
    assert.doesNotMatch(html, /id="check-gadget-email-o1"[^>]*checked=""/);
    assert.match(html, /aria-label="Pagato: ordine di Luca Rossi"/);
  });

  it("«Email» è un link mailto già scritto; «Ricevuta» c'è solo se la pagina sa aprirla", () => {
    const withReceipt = list([order()], 1);
    assert.match(withReceipt, /id="btn-gadget-email-o1"[^>]*href="mailto:anna@example\.org\?subject=Ordine"/);
    assert.match(withReceipt, /id="btn-gadget-receipt-o1"/);
    const without = list([order()], 1, handlers({ onReceipt: undefined }));
    assert.doesNotMatch(without, /id="btn-gadget-receipt-o1"/);
  });

  it('il filtro mostra quanti ordini ci sono in ogni gruppo', () => {
    const tx = text(list([order()], 1));
    assert.match(tx, /Tutti gli ordini \(1\)/);
    assert.match(tx, /Email da inviare \(1\)/);
    assert.match(tx, /Da pagare \(0\)/);
    assert.match(tx, /Da consegnare \(1\)/);
  });

  it('vuoto: senza ordini invita a registrarne uno; con i filtri dice che non ce ne sono', () => {
    assert.match(text(list([], 0)), /Nessun ordine Registra il primo/);
    assert.match(text(list([], 3)), /Nessun ordine con questi filtri/);
  });
});

describe('GadgetOrderForm', () => {
  it('nuovo ordine: primo articolo scelto, prezzo dal catalogo, totale e data di oggi', () => {
    const html = renderToStaticMarkup(
      <GadgetOrderForm
        initial={emptyOrderForm([gadget], '2027-05-15')}
        gadgets={[gadget]}
        members={[]}
        onSubmit={noop}
        onCancel={noop}
      />,
    );
    assert.match(html, /id="input-gadget-order-member"/);
    assert.match(html, /id="input-gadget-order-phone"/);
    assert.match(html, /id="textarea-gadget-order-notes"/);
    assert.match(html, /id="input-gadget-order-price"[^>]*value="15"/);
    assert.match(text(html), /Disponibili: S, M, L/);
    assert.match(text(html), /Totale 15,00 €/);
  });

  it('senza articoli in catalogo lo dice subito', () => {
    const html = renderToStaticMarkup(
      <GadgetOrderForm
        initial={emptyOrderForm([], '2027-05-15')}
        gadgets={[]}
        members={[]}
        onSubmit={noop}
        onCancel={noop}
      />,
    );
    assert.match(text(html), /Aggiungi prima un articolo al catalogo/);
  });
});

describe('GadgetsSection', () => {
  const profile = { name: 'ASD Prova', activeYear: 2027 } as AssociationProfile;
  const page = (orders: GadgetOrder[]) =>
    renderToStaticMarkup(
      <ToastProvider>
        <GadgetsSection
          gadgets={[gadget]}
          gadgetOrders={orders}
          members={[]}
          profile={profile}
          onAddGadgetItem={noop}
          onUpdateGadgetItem={noop}
          onDeleteGadgetItem={noop}
          onAddGadgetOrder={noop}
          onChangeGadgetOrder={noop}
          onDeleteGadgetOrder={noop}
          onImportGadgetOrders={noop}
          now={new Date(2027, 4, 15)}
        />
      </ToastProvider>,
    );

  it('riepilogo in una riga al posto delle quattro schede', () => {
    const html = page([
      order(),
      order({
        id: 'o2',
        childName: 'Marta',
        isPaid: false,
        isDelivered: true,
        confirmationEmailSent: true,
        totalPrice: 8.5,
      }),
    ]);
    const summary = text(html.match(/data-testid="gadgets-summary"[^>]*>(.*?)<\/p>/)?.[1] ?? '');
    assert.equal(summary, '2 ordini · 1 da consegnare · Incassati 30,00 €, da incassare 8,50 € · 1 email da inviare');
  });

  it('testata: «Nuovo ordine» e «Altro»; catalogo e ordini sotto', () => {
    const html = page([order()]);
    assert.match(html, /id="btn-gadgets-new-order"/);
    assert.match(text(html), /Nuovo ordine Altro/);
    assert.match(html, /data-testid="gadgets-catalog"/);
    assert.match(html, /id="btn-gadget-edit-g1"/);
    assert.match(html, /data-testid="gadget-order-o1"/);
  });
});
