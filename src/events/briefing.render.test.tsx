import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { renderToStaticMarkup } from 'react-dom/server';
import type { EventItem, PreEventBriefing, PreEventParticipantAlert } from '../types';
import { EventBriefing } from './EventBriefing';

// Redesign tappa 2b-1c — Briefing di sicurezza (EVE-20, EVE-21).

const text = (fragment: string): string =>
  fragment.replace(/<[^>]*>/g, ' ').replace(/&#x27;/g, "'").replace(/\s+/g, ' ').trim();

const alert = (over: Partial<PreEventParticipantAlert>): PreEventParticipantAlert =>
  ({
    bookingId: 'bk1', childName: 'Anna Rossi', parentName: 'Ada Rossi', memberFound: true,
    cardStatus: 'ok', cardDetails: '', allergies: '', specialConditions: '', photoConsent: true,
    emailSent: false, balancePending: 0, ...over,
  }) as PreEventParticipantAlert;

const anna = alert({ bookingId: 'bk1', childName: 'Anna Rossi', cardStatus: 'missing', cardDetails: 'Tessera non attiva' });
const luca = alert({ bookingId: 'bk2', childName: 'Luca Bianchi', allergies: 'Arachidi'.repeat(40), photoConsent: false });

const briefing = (over: Partial<PreEventBriefing> = {}): PreEventBriefing => ({
  event: { id: 'ev-1', name: 'Uscita' } as EventItem,
  daysUntilEvent: 10,
  totalConfirmed: 2,
  missingOrExpiredCardList: [anna],
  allergiesList: [luca],
  specialNeedsList: [],
  noPhotoConsentList: [luca],
  pendingEmailsList: [],
  allParticipants: [anna, luca],
  ...over,
});

const yes = () => true;
const noop = () => {};

describe('EventBriefing', () => {
  it('mostra i numeri come badge con testo e dice che conta solo i confermati', () => {
    const html = renderToStaticMarkup(<EventBriefing briefing={briefing()} canOpenCard={yes} onOpenCard={noop} />);
    const plain = text(html);
    assert.match(html, /data-testid="events-briefing"/);
    assert.match(plain, /Briefing di sicurezza · 2 confermati/);
    assert.match(plain, /Tessere da sistemare: 1/);
    assert.match(plain, /Allergie: 1/);
    assert.match(plain, /Senza consenso foto: 1/);
    assert.doesNotMatch(plain, /Note: /);
    assert.doesNotMatch(html, /[▾▴]/);
  });

  it('chiuso: dettagli nascosti, pulsante con aria-expanded="false"', () => {
    const html = renderToStaticMarkup(<EventBriefing briefing={briefing()} canOpenCard={yes} onOpenCard={noop} />);
    assert.match(html, /aria-expanded="false"/);
    // I dettagli chiusi non esistono: aria-controls non deve puntare a un id che non c'è.
    assert.doesNotMatch(html, /aria-controls=/);
    assert.match(text(html), /Mostra dettagli/);
    assert.doesNotMatch(text(html), /Inserisci tessera/);
  });

  it('aperto: tessera da inserire col nome, gruppi vuoti con la loro frase, testi lunghi che vanno a capo', () => {
    const html = renderToStaticMarkup(
      <EventBriefing briefing={briefing()} canOpenCard={yes} onOpenCard={noop} defaultOpen />
    );
    const plain = text(html);
    assert.match(html, /aria-expanded="true"/);
    assert.match(plain, /Nascondi dettagli/);
    assert.match(html, /aria-label="Inserisci tessera di Anna Rossi"/);
    assert.match(plain, /Tessera non attiva/);
    assert.match(plain, /Nessuna nota particolare\./);
    assert.match(plain, /Luca Bianchi .*Non fotografare/);
    assert.match(html, /<[^>]*class="[^"]*break-words[^"]*"[^>]*>(?:(?!<\/).)*Arachidi/);
  });

  it("senza l'iscrizione non c'è il pulsante della tessera", () => {
    const html = renderToStaticMarkup(
      <EventBriefing briefing={briefing()} canOpenCard={() => false} onOpenCard={noop} defaultOpen />
    );
    assert.doesNotMatch(text(html), /Inserisci tessera/);
    assert.match(text(html), /Tessera non attiva/);
  });

  it('tutto a posto: "Tutto in ordine"', () => {
    const ok = alert({ bookingId: 'bk3' });
    const html = renderToStaticMarkup(
      <EventBriefing
        briefing={briefing({ totalConfirmed: 1, missingOrExpiredCardList: [], allergiesList: [], noPhotoConsentList: [], allParticipants: [ok] })}
        canOpenCard={yes}
        onOpenCard={noop}
      />
    );
    assert.match(text(html), /Tutto in ordine/);
  });

  it('nessun confermato: una riga, niente dettagli da aprire', () => {
    const html = renderToStaticMarkup(
      <EventBriefing
        briefing={briefing({ totalConfirmed: 0, missingOrExpiredCardList: [], allergiesList: [], noPhotoConsentList: [], allParticipants: [] })}
        canOpenCard={yes}
        onOpenCard={noop}
      />
    );
    assert.match(text(html), /Nessun iscritto confermato\./);
    assert.doesNotMatch(text(html), /Mostra dettagli/);
    assert.doesNotMatch(text(html), /Tutto in ordine/);
  });
});
