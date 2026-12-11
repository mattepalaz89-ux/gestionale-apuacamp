import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { renderToStaticMarkup } from 'react-dom/server';
import type { EventBooking, EventItem, Member } from '../types';
import { INITIAL_ASSOCIATION_PROFILE } from '../data/initialData';
import { findStyleViolations } from '../ui/styleRules';
import { MemberCardForm } from './MemberCardForm';
import { DiscountForm } from './DiscountForm';
import { PaymentCashDialog } from './PaymentCashDialog';
import { HomonymDialog } from './HomonymDialog';
import { cardFormFrom } from './cardForm';
import { discountFormFrom } from './discountForm';

// Redesign tappa 2b-1f — finestre tessera, quota, cassa e omonimi (EVE-24, 25, 27, 32).

const text = (fragment: string): string =>
  fragment.replace(/<[^>]*>/g, ' ').replace(/&#x27;/g, "'").replace(/&quot;/g, '"').replace(/\s+/g, ' ').trim();
const noop = () => {};
const profile = { ...INITIAL_ASSOCIATION_PROFILE, affiliation: 'Affiliata CSEN', activeYear: 2027 };
const h3 = (html: string) => [...html.matchAll(/<h3[^>]*>([^<]*)<\/h3>/g)].map((m) => text(m[1]));

function assertLabelled(html: string): void {
  const ids = [...html.matchAll(/<(?:input|select|textarea)(?![^>]*type="checkbox")[^>]*\sid="([^"]+)"/g)].map((m) => m[1]);
  const controls = [...html.matchAll(/<(?:input|select|textarea)(?![^>]*type="checkbox")[^>]*>/g)];
  assert.equal(ids.length, controls.length, 'ogni controllo ha un id');
  for (const id of ids) assert.match(html, new RegExp(`<label[^>]*for="${id}"`), `etichetta per ${id}`);
  const boxes = (html.match(/type="checkbox"/g) ?? []).length;
  const wrapped = (html.match(/<label[^>]*>\s*<input[^>]*type="checkbox"/g) ?? []).length;
  assert.equal(wrapped, boxes, 'caselle dentro la loro etichetta');
}

const bk: EventBooking = {
  id: 'bk-1', eventId: 'ev-1', eventName: 'Uscita', childName: 'Zeno Nuovo', parentName: 'Ada Nuovo', confirmed: true,
  depositAmount: 70, balanceAmount: 60, isDepositPaid: true, isBalancePaid: false, totalPrice: 130, annualCardValid: false,
  extraInsurancePaid: false, paymentMethod: 'Bonifico',
};
const ev = { id: 'ev-1', name: 'Uscita', memberPrice: 130 } as EventItem;

describe('MemberCardForm', () => {
  const html = renderToStaticMarkup(
    <MemberCardForm initial={cardFormFrom(bk, undefined, '2027-03-10')} existing={false} profile={profile} onSubmit={noop} onCancel={noop} />
  );
  it('tre gruppi, id conservati, pulsante "Aggiungi ai soci"', () => {
    assert.deepEqual(h3(html), ['Socio e genitore', 'Tessera e assicurazione', 'Salute e foto']);
    assert.match(html, /id="input-event-sync-card-number"/);
    assert.match(html, /<button[^>]*id="btn-confirm-event-member-sync"[^>]*>Aggiungi ai soci<\/button>/);
    assert.match(text(html), /Non è ancora in anagrafica/);
  });
  it('emissione a marzo: "Tessera 365" non si può scegliere', () => {
    assert.match(html, /<option value="tessera_365" disabled="">/);
  });
  it('quota e data dell\'incasso con etichetta; nessun "US ACLI"; ogni campo ha l\'etichetta', () => {
    assert.match(text(html), /Quota tessera \(€\)/);
    assert.match(text(html), /Data dell'incasso/);
    assert.doesNotMatch(html, /ACLI/);
    assertLabelled(html);
  });
  it('socio già in anagrafica: "Salva tessera e dati"', () => {
    const existing = renderToStaticMarkup(
      <MemberCardForm initial={cardFormFrom(bk, undefined, '2027-03-10')} existing profile={profile} onSubmit={noop} onCancel={noop} />
    );
    assert.match(existing, />Salva tessera e dati</);
    assert.match(text(existing), /Già in anagrafica/);
  });
});

describe('DiscountForm', () => {
  const initial = { ...discountFormFrom(bk, ev), discountType: 'percent' as const, discountValue: '10' };
  it('"Da pagare 117,00 €" con il 10 % su 130 e campo buono con il disponibile', () => {
    const html = renderToStaticMarkup(<DiscountForm initial={initial} available={30} labelsListId="lst" onSubmit={noop} onCancel={noop} />);
    assert.match(text(html), /Da pagare 117,00\s€/);
    assert.match(text(html), /Buono spesa \(€\)/);
    assert.match(text(html), /Disponibile 30,00\s€/);
    assert.match(html, /list="lst"/);
    assertLabelled(html);
  });
  it('senza buono disponibile il campo non c\'è', () => {
    const html = renderToStaticMarkup(<DiscountForm initial={initial} available={0} labelsListId="lst" onSubmit={noop} onCancel={noop} />);
    assert.doesNotMatch(text(html), /Buono spesa/);
  });
});

describe('PaymentCashDialog', () => {
  it('saldo: titolo, nome, importo ed evento, data e canale con etichetta', () => {
    const html = renderToStaticMarkup(
      <PaymentCashDialog
        prompt={{ booking: bk, kind: 'balance', amount: 60, method: 'POS', date: '2027-04-02' }}
        eventName="Uscita"
        onChange={noop}
        onRecord={noop}
        onSkip={noop}
      />
    );
    assert.match(text(html), /Registrare il saldo in cassa\?/);
    assert.match(text(html), /Zeno Nuovo · 60,00\s€ · Uscita/);
    assert.match(text(html), /Solo segna pagato/);
    assert.match(text(html), /Registra in cassa/);
    assertLabelled(html);
  });
});

describe('HomonymDialog', () => {
  const a = { id: 'm-1', childName: 'Anna Rossi', birthDate: '2018-02-01', parentName: 'Paola', membershipCardNumber: 'T-1', childFiscalCode: 'AAA' } as Member;
  const b = { id: 'm-2', childName: 'Anna Rossi', birthDate: '', parentName: 'Bea', membershipCardNumber: '', childFiscalCode: '' } as Member;
  it('un pulsante per socio con i dati per distinguerli, "Lascia non collegato", "1 di 2"', () => {
    const html = renderToStaticMarkup(
      <HomonymDialog item={{ childName: 'Anna Rossi', candidates: [a, b] }} position={1} total={2} onLink={noop} onSkip={noop} />
    );
    assert.match(text(html), /Più soci si chiamano Anna Rossi/);
    assert.match(text(html), /1 di 2/);
    assert.match(text(html), /Nato\/a il 1 febbraio 2018 · genitore Paola · tessera T-1/);
    assert.doesNotMatch(html, /sm:flex-row/, 'il pulsante sta sotto i dati, non accanto');
    assert.match(text(html), /Nato\/a il – · genitore Bea · tessera –/);
    assert.equal((html.match(/Collega Anna Rossi/g) ?? []).length, 2);
    assert.match(text(html), /Lascia non collegato/);
  });
});

describe('stile', () => {
  it('le quattro finestre rispettano le regole di stile', async () => {
    const { readFileSync } = await import('node:fs');
    for (const f of ['MemberCardForm', 'DiscountForm', 'PaymentCashDialog', 'HomonymDialog']) {
      assert.deepEqual(findStyleViolations(readFileSync(`src/events/${f}.tsx`, 'utf8')), [], f);
    }
  });
});
