import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { renderToStaticMarkup } from 'react-dom/server';
import { EventHeader, type EventHeaderProps } from './EventHeader';
import { INITIAL_ASSOCIATION_PROFILE } from '../data/initialData';
import type { EventItem } from '../types';

// Redesign tappa 2b-1a — Testata della pagina Eventi: scelta dell'evento, dati, azioni.

const noop = () => {};
const text = (fragment: string): string => fragment.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
const buttons = (html: string): string[] => html.match(/<button[\s\S]*?<\/button>/g) ?? [];

const ev = (id: string, name: string, extra: Partial<EventItem> = {}): EventItem => ({
  id,
  name,
  category: 'rifugio',
  date: '2027-05-15',
  location: 'Rifugio Forte dei Marmi',
  memberPrice: 100,
  nonMemberPrice: 120,
  status: 'aperto',
  ...extra,
});

const base: EventHeaderProps = {
  events: [],
  bookingCounts: {},
  currentEvent: null,
  profile: INITIAL_ASSOCIATION_PROFILE,
  busy: false,
  status: null,
  onDismissStatus: noop,
  onSelectEvent: noop,
  onAddBooking: noop,
  onNewEvent: noop,
  onEditEvent: noop,
  onDeleteEvent: noop,
  onDownloadTemplate: noop,
  onImportFile: noop,
  onSaveSheetToDrive: noop,
  onOpenFormBuilder: noop,
  onSyncFormResponses: noop,
};

const render = (props: Partial<EventHeaderProps>) => renderToStaticMarkup(<EventHeader {...base} {...props} />);

describe('EventHeader senza eventi', () => {
  const html = render({});

  it('mostra lo stato vuoto con "Crea evento"', () => {
    assert.match(text(html), /Nessun evento/);
    assert.ok(buttons(html).some((b) => text(b) === 'Crea evento'));
  });

  it('non mostra "Aggiungi iscritto" né "Nuovo evento"', () => {
    assert.doesNotMatch(html, /btn-events-add-participant/);
    assert.ok(!buttons(html).some((b) => text(b) === 'Nuovo evento'));
  });
});

describe('EventHeader con due eventi', () => {
  const a = ev('ev-a', 'Uscita al rifugio');
  const b = ev('ev-b', 'Campo estivo', { conditions: 'Tessera valida', category: 'summer_camp' });
  const html = render({ events: [a, b], bookingCounts: { 'ev-a': 3, 'ev-b': 12 }, currentEvent: b });

  it('solo l\'evento scelto ha aria-pressed="true", con il numero di iscritti', () => {
    const pressed = buttons(html).filter((x) => x.includes('aria-pressed="true"'));
    assert.equal(pressed.length, 1);
    assert.equal(text(pressed[0]), 'Campo estivo 12');
    assert.ok(buttons(html).some((x) => x.includes('aria-pressed="false"') && text(x) === 'Uscita al rifugio 3'));
  });

  it('il gruppo di scelta ha un nome', () => {
    assert.match(html, /role="group"[^>]*aria-label="Scegli evento"/);
  });

  it('azione principale "Aggiungi iscritto" con l\'id conservato, poi "Nuovo evento" e "Altro"', () => {
    const add = buttons(html).find((x) => x.includes('id="btn-events-add-participant"'));
    assert.ok(add);
    assert.equal(text(add), 'Aggiungi iscritto');
    assert.ok(buttons(html).some((x) => text(x) === 'Nuovo evento'));
    assert.ok(buttons(html).some((x) => /aria-label="Altro"/.test(x) || text(x) === 'Altro'));
  });

  it('titolo, data per esteso, luogo e prezzi', () => {
    assert.match(html, /<h2[^>]*>Campo estivo<\/h2>/);
    assert.match(text(html), /15 maggio 2027/);
    assert.match(text(html), /Rifugio Forte dei Marmi/);
    assert.match(text(html), /Soci 100,00\s€ · Non soci 120,00\s€/);
  });

  it('"Condizioni e note" c\'è, chiuso', () => {
    const toggle = buttons(html).find((x) => text(x) === 'Condizioni e note');
    assert.ok(toggle);
    assert.match(toggle, /aria-expanded="false"/);
  });

  it('niente "US ACLI" e niente frecce di testo', () => {
    assert.doesNotMatch(html, /US ACLI/);
    assert.doesNotMatch(html, /[▾▴]/);
  });
});

describe('EventHeader: dettagli', () => {
  it('senza condizioni né note non c\'è "Condizioni e note"', () => {
    const a = ev('ev-a', 'Uscita');
    const html = render({ events: [a], currentEvent: a });
    assert.ok(!buttons(html).some((x) => text(x) === 'Condizioni e note'));
  });

  it('il messaggio di stato ha role="status", il testo e il link', () => {
    const a = ev('ev-a', 'Uscita');
    const html = render({
      events: [a],
      currentEvent: a,
      status: { text: 'Foglio salvato su Drive.', linkUrl: 'https://example.org/foglio', linkLabel: 'Apri il foglio' },
    });
    assert.match(html, /role="status"/);
    assert.match(text(html), /Foglio salvato su Drive\./);
    assert.match(html, /href="https:\/\/example.org\/foglio"/);
    assert.match(text(html), /Apri il foglio/);
  });
});
