import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { renderToStaticMarkup } from 'react-dom/server';
import type { EventItem, Member } from '../types';
import { INITIAL_ASSOCIATION_PROFILE } from '../data/initialData';
import { EventForm } from './EventForm';
import { BookingForm } from './BookingForm';
import { eventFormFrom, newEventForm } from './eventForm';
import { newBookingForm } from './bookingForm';

// Redesign tappa 2b-1e — moduli "Nuovo evento" / "Modifica evento" e "Aggiungi iscritto" (EVE-02, 03, 06).

const text = (fragment: string): string =>
  fragment.replace(/<[^>]*>/g, ' ').replace(/&#x27;/g, "'").replace(/&quot;/g, '"').replace(/\s+/g, ' ').trim();
const noop = () => {};
const profile = { ...INITIAL_ASSOCIATION_PROFILE, affiliation: 'Affiliata CSEN', activeYear: 2027 };
const h3 = (html: string) => [...html.matchAll(/<h3[^>]*>([^<]*)<\/h3>/g)].map((m) => text(m[1]));

/** Ogni input (non casella), select e textarea ha un'etichetta collegata; ogni casella sta dentro la sua etichetta. */
function assertLabelled(html: string): void {
  const ids = [...html.matchAll(/<(?:input|select|textarea)(?![^>]*type="checkbox")[^>]*\sid="([^"]+)"/g)].map((m) => m[1]);
  const controls = [...html.matchAll(/<(?:input|select|textarea)(?![^>]*type="checkbox")[^>]*>/g)];
  assert.equal(ids.length, controls.length, 'ogni controllo ha un id');
  for (const id of ids) assert.match(html, new RegExp(`<label[^>]*for="${id}"`), `etichetta per ${id}`);
  const boxes = (html.match(/type="checkbox"/g) ?? []).length;
  const wrapped = (html.match(/<label[^>]*>\s*<input[^>]*type="checkbox"/g) ?? []).length;
  assert.equal(wrapped, boxes, 'caselle dentro la loro etichetta');
}

const ev: EventItem = {
  id: 'ev-1', name: 'Uscita', category: 'rifugio', date: '2027-05-15', location: '', memberPrice: 130, nonMemberPrice: 150,
  depositDefault: 70, defaultDiscountType: 'percent', defaultDiscountValue: 10, defaultDiscountLabel: 'Fratelli', status: 'aperto',
};
const anna = { id: 'm-1', childName: 'Anna Rossi', parentName: 'Paola Rossi' } as Member;
const luca = { id: 'm-2', childName: 'Luca Bianchi', parentName: 'Marco Bianchi' } as Member;

describe('EventForm', () => {
  const html = renderToStaticMarkup(
    <EventForm initial={newEventForm(profile)} editing={false} profile={profile} labelsListId="lst" onSubmit={noop} onCancel={noop} />
  );

  it('nuovo evento: quattro gruppi e "Crea evento"', () => {
    assert.deepEqual(h3(html), ['Dati', 'Quote', 'Sconto proposto agli iscritti', 'Condizioni e note']);
    assert.match(html, /<button[^>]*id="btn-save-event"[^>]*type="submit"[^>]*>.*Crea evento|<button[^>]*type="submit"[^>]*id="btn-save-event"[^>]*>.*Crea evento/);
    assert.match(text(html), /Annulla/);
  });

  it('ogni campo ha la sua etichetta; senza sconto niente valore né dicitura', () => {
    assertLabelled(html);
    assert.doesNotMatch(text(html), /Sconto \(%\)|Sconto \(€\)|Dicitura in ricevuta/);
    assert.match(text(html), /Tessera CSEN in corso di validità/);
  });

  it('modifica con sconto in percentuale: "Salva modifiche", valore e dicitura con i suggerimenti', () => {
    const edit = renderToStaticMarkup(
      <EventForm initial={eventFormFrom(ev)} editing profile={profile} labelsListId="lst" onSubmit={noop} onCancel={noop} />
    );
    assert.match(text(edit), /Salva modifiche/);
    assert.match(text(edit), /Sconto \(%\)/);
    assert.match(edit, /list="lst"/);
    assertLabelled(edit);
  });
});

describe('BookingForm', () => {
  const render = (initial = newBookingForm(ev, '2027-03-01'), members: Member[] = [anna, luca]) =>
    renderToStaticMarkup(
      <BookingForm
        event={ev}
        members={members}
        voucherCredits={{ 'm-1': 20 }}
        initial={initial}
        labelsListId="lst"
        onSubmit={noop}
        onCancel={noop}
      />
    );

  it('evento, gruppi, conti: quota base e "Da pagare" con lo sconto del 10 %', () => {
    const html = render();
    const plain = text(html);
    assert.match(plain, /Uscita · 15\/05\/2027/);
    assert.deepEqual(h3(html), ['Chi partecipa', 'Quota', 'Pagamento', 'Note']);
    assert.match(plain, /Quota base 130,00\s€/);
    assert.match(plain, /Da pagare 117,00\s€/);
    assert.match(html, /id="btn-confirm-booking"/);
    assertLabelled(html);
  });

  it('nuovo partecipante: casella dell\'anagrafica, niente buono; il socio si cerca scrivendo', () => {
    const html = render();
    assert.match(text(html), /Aggiungi anche in anagrafica soci/);
    assert.doesNotMatch(text(html), /Buono regalo da usare/);
    // Patch C-1: campo di ricerca (combobox) con l'elenco dei suggerimenti, vuoto finché non si scrive.
    assert.match(html, /<input[^>]*role="combobox"[^>]*aria-expanded="false"/);
    assert.match(html, /placeholder="Scrivi nome o cognome"/);
    assert.match(text(html), /Scrivi il nome del socio o del genitore/);
    assert.doesNotMatch(text(html), /Luca Bianchi · Marco Bianchi/);
  });

  it('socio con buono: il campo mostra il socio scelto (con «Togli»), campo del buono, niente casella dell\'anagrafica', () => {
    const html = render({ ...newBookingForm(ev, '2027-03-01'), memberId: 'm-1' });
    assert.match(html, /role="combobox"[^>]*value="Anna Rossi · Paola Rossi · buono 20,00\s€"/);
    assert.match(html, /aria-label="Togli il socio scelto"/);
    assert.match(text(html), /Buono regalo da usare \(€\)/);
    assert.match(text(html), /Disponibile 20,00\s€/);
    assert.doesNotMatch(text(html), /Aggiungi anche in anagrafica soci/);
  });

  it('registra in cassa con la data solo se qualcosa è già incassato', () => {
    assert.match(text(render()), /Registra l'incasso in cassa.*Data dell'incasso/);
    const unpaid = text(render({ ...newBookingForm(ev, '2027-03-01'), depositPaid: false, balancePaid: false }));
    assert.doesNotMatch(unpaid, /Registra l'incasso in cassa|Data dell'incasso/);
  });
});
