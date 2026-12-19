import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { renderToStaticMarkup } from 'react-dom/server';
import type { GiftVoucher, Member } from '../types';
import { GiftVoucherList, VouchersSummary } from './GiftVoucherList';
import { CancelVoucherForm, LinkVoucherForm, NewGiftVoucherForm, UseVoucherForm } from './GiftVoucherForms';
import { GiftVoucherPanelBody, giftVoucherActions, type GiftVoucherActionHandlers } from './GiftVoucherPanel';
import { newVoucherForm } from './voucherForms';
import { GiftVoucherDesigner } from './GiftVoucherDesigner';
import { ToastProvider } from '../ui/Toast';
import type { AssociationProfile } from '../types';

// Pacchetto E-2 — pagina «Buoni regalo».

const text = (fragment: string): string =>
  fragment
    .replace(/<[^>]*>/g, ' ')
    .replace(/&#x27;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim();
const noop = () => {};
const TODAY = '2027-05-15';

function assertLabelled(html: string): void {
  const ids = [...html.matchAll(/<(?:input|select|textarea)(?![^>]*type="checkbox")[^>]*\sid="([^"]+)"/g)].map(
    (m) => m[1],
  );
  const controls = [...html.matchAll(/<(?:input|select|textarea)(?![^>]*type="checkbox")[^>]*>/g)];
  assert.equal(ids.length, controls.length, 'ogni controllo ha un id');
  for (const id of ids) assert.match(html, new RegExp(`<label[^>]*for="${id}"`), `etichetta per ${id}`);
}

const gv = (over: Partial<GiftVoucher> = {}): GiftVoucher => ({
  id: 'gv1',
  code: 'BR-2027-001',
  year: 2027,
  progressive: 1,
  issueDate: '2027-01-10',
  amount: 50,
  buyerName: 'Nonna Pina',
  beneficiaryMemberId: 'm1',
  beneficiaryName: 'Anna Rossi',
  paymentMethod: 'Contanti',
  transactionId: 'tx1',
  status: 'attivo',
  uses: [{ id: 'u1', date: '2027-03-01', amount: 20, description: 'Uscita al rifugio', bookingId: 'bk1' }],
  ...over,
});
const anna = { id: 'm1', childName: 'Anna Rossi', parentName: 'Paola Rossi' } as Member;

describe('riepilogo ed elenco', () => {
  it('conta i buoni da usare, il valore e quelli in sospeso', () => {
    const html = renderToStaticMarkup(
      <VouchersSummary vouchers={[gv(), gv({ id: 'gv2', beneficiaryMemberId: undefined, uses: [] })]} today={TODAY} />,
    );
    assert.match(text(html), /2 buoni da usare · valore da usare 80,00\s€ · 1 in sospeso/);
  });

  it('riga: codice, a chi va, stato, residuo e scadenza; si apre col pulsante', () => {
    const html = renderToStaticMarkup(
      <GiftVoucherList
        rows={[
          gv({ expiryDate: '2027-12-31' }),
          gv({
            id: 'gv2',
            code: 'BR-2027-002',
            beneficiaryMemberId: undefined,
            beneficiaryName: 'Marta Neri',
            uses: [],
          }),
        ]}
        total={2}
        today={TODAY}
        onOpen={noop}
        onClearFilters={noop}
        onNew={noop}
      />,
    );
    const body = text(html);
    assert.match(body, /BR-2027-001/);
    assert.match(body, /Anna Rossi/);
    assert.match(body, /Attivo/);
    assert.match(body, /Resta 30,00\s€ di 50,00\s€/);
    assert.match(body, /Scade il 31\/12\/2027/);
    assert.match(body, /Marta Neri \(non ancora socio\)/);
    assert.match(body, /In sospeso/);
    assert.match(html, /aria-label="Apri il buono BR-2027-002"/);
  });

  it('vuoto: spiegazione e «Nuovo buono regalo»; filtrato: «Togli i filtri»', () => {
    const empty = text(
      renderToStaticMarkup(
        <GiftVoucherList rows={[]} total={0} today={TODAY} onOpen={noop} onClearFilters={noop} onNew={noop} />,
      ),
    );
    assert.match(empty, /Nessun buono regalo/);
    assert.match(empty, /Nuovo buono regalo/);
    const filtered = text(
      renderToStaticMarkup(
        <GiftVoucherList rows={[]} total={3} today={TODAY} onOpen={noop} onClearFilters={noop} onNew={noop} />,
      ),
    );
    assert.match(filtered, /Nessun buono con questi filtri/);
    assert.match(filtered, /Togli i filtri/);
  });
});

describe('moduli', () => {
  it('nuovo buono: campi con etichetta, nome se non è socio, avviso della ricevuta', () => {
    const html = renderToStaticMarkup(
      <NewGiftVoucherForm members={[anna]} initial={newVoucherForm(TODAY)} onSubmit={noop} onCancel={noop} />,
    );
    assertLabelled(html);
    const body = text(html);
    for (const s of [
      'Chi paga (socio)',
      'Chi paga (se non è socio)',
      'A chi va (socio)',
      'A chi va (se non è ancora socio)',
      'Valore (€)',
      'Scadenza (facoltativa)',
      'Pagamento',
      'Registra il buono',
    ]) {
      assert.ok(body.includes(s), s);
    }
    assert.match(body, /si apre la ricevuta per chi paga/);
    assert.match(html, /id="btn-voucher-submit"/);
  });

  it('uso a mano, collegamento e annullamento: campi con etichetta', () => {
    const use = renderToStaticMarkup(<UseVoucherForm remaining={30} today={TODAY} onSubmit={noop} onCancel={noop} />);
    assertLabelled(use);
    assert.match(text(use), /Resta 30,00\s€/);
    assertLabelled(renderToStaticMarkup(<LinkVoucherForm members={[anna]} onSubmit={noop} onCancel={noop} />));
    const cancel = renderToStaticMarkup(<CancelVoucherForm onSubmit={noop} onCancel={noop} />);
    assertLabelled(cancel);
    assert.match(text(cancel), /L’entrata in Cassa non cambia/);
  });
});

describe('scheda del buono', () => {
  const handlers: GiftVoucherActionHandlers = {
    onUse: noop,
    onLink: noop,
    onCancel: noop,
    onDownloadPng: noop,
    onDownloadPdf: noop,
  };

  it('dati, residuo e usi; si toglie solo l’uso a mano', () => {
    const v = gv({ uses: [...gv().uses, { id: 'u2', date: '2027-04-02', amount: 5, description: 'Canoa' }] });
    const html = renderToStaticMarkup(<GiftVoucherPanelBody voucher={v} today={TODAY} onRemoveUse={noop} />);
    const body = text(html);
    assert.match(body, /Resta da usare 25,00\s€/);
    assert.match(body, /Pagato da Nonna Pina/);
    assert.match(body, /Uscita al rifugio/);
    assert.match(body, /iscrizione/);
    assert.match(body, /Canoa/);
    assert.match(body, /a mano/);
    assert.equal((html.match(/aria-label="Togli l’uso del/g) ?? []).length, 1);
    assert.match(html, /aria-label="Togli l’uso del 02\/04\/2027 \(5,00\s€\)"/);
  });

  it('azioni secondo lo stato', () => {
    const ids = (v: GiftVoucher) => giftVoucherActions(v, TODAY, handlers).map((a) => a.id);
    assert.deepEqual(ids(gv()), ['use', 'png', 'pdf', 'cancel']);
    assert.deepEqual(ids(gv({ beneficiaryMemberId: undefined })), ['use', 'link', 'png', 'pdf', 'cancel']);
    assert.deepEqual(ids(gv({ status: 'annullato', cancelReason: 'Errore' })), ['png', 'pdf']);
    assert.deepEqual(ids(gv({ expiryDate: '2027-01-01' })), ['png', 'pdf', 'cancel']);
  });

  it('annullato: data e motivo', () => {
    const html = renderToStaticMarkup(
      <GiftVoucherPanelBody
        voucher={gv({ status: 'annullato', cancelReason: 'Doppione', cancelledAt: '2027-05-01' })}
        today={TODAY}
        onRemoveUse={noop}
      />,
    );
    assert.match(text(html), /Annullato il 01\/05\/2027\. Motivo: Doppione/);
  });
});

describe('GiftVoucherDesigner', () => {
  const profile = { name: 'ASD Prova', activeYear: 2027 } as AssociationProfile;
  const html = renderToStaticMarkup(
    <ToastProvider>
      <GiftVoucherDesigner profile={profile} sample={null} onChangeProfile={noop} onClose={noop} />
    </ToastProvider>,
  );

  it('ogni controllo ha la sua etichetta', () => assertLabelled(html.replace(/<input[^>]*type="file"[^>]*>/g, '')));

  it('campi del buono, salva e ripristina', () => {
    for (const label of ['Nome di chi riceve il buono', 'Numero del buono', 'Valore']) {
      assert.match(text(html), new RegExp(label));
    }
    assert.match(html, /id="btn-voucher-designer-save"/);
    assert.match(html, /id="btn-voucher-designer-reset"/);
    assert.match(html, /id="btn-voucher-bg-upload"/);
    assert.doesNotMatch(html, /id="btn-voucher-bg-remove"/);
  });
});
