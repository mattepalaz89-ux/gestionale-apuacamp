import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { renderToStaticMarkup } from 'react-dom/server';
import type { EventBooking, Member } from '../types';
import { participantNeeds, paymentState } from './participants';
import { ParticipantsTable } from './ParticipantsTable';
import { ParticipantList } from './ParticipantList';
import { ParticipantPanel } from './ParticipantPanel';
import { ParticipantsSection } from './ParticipantsSection';
import type { ParticipantHandlers, ParticipantView } from './participantBadges';

// Redesign tappa 2b-1b — Iscritti: tabella (computer), lista (telefono), scheda dell'iscritto.

const noop = () => {};
const text = (fragment: string): string => fragment.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();

const handlers: ParticipantHandlers = {
  onOpen: noop, onToggleConfirmed: noop, onToggleDeposit: noop, onToggleBalance: noop, onToggleEmail: noop,
  onOpenCard: noop, onOpenDiscount: noop, onReceipt: noop, emailHref: () => null, onSendEmail: noop, onWithdraw: noop,
};

const booking = (over: Partial<EventBooking> = {}): EventBooking => ({
  id: 'bk1', eventId: 'ev-1', eventName: 'Uscita', childName: 'Anna Rossi', parentName: 'Ada Rossi',
  parentPhone: '333 1234567', parentEmail: 'ada@example.org',
  confirmed: true, depositAmount: 30, balanceAmount: 70, isDepositPaid: true, isBalancePaid: false,
  totalPrice: 100, annualCardValid: false, extraInsurancePaid: false, paymentMethod: 'Bonifico',
  ...over,
});
const member = (over: Partial<Member> = {}): Member =>
  ({ id: 'm-1', childName: 'Anna Rossi', allergies: '', notesConditions: '', photoConsent: true, ...over }) as Member;

function row(b: EventBooking, m: Member | undefined, cardNeedsAction = false): ParticipantView {
  return {
    booking: b, member: m, needs: participantNeeds(b, m), payment: paymentState(b),
    cardNeedsAction, cardDetails: cardNeedsAction ? 'Tessera scaduta il 31/12/2026' : '',
  };
}

describe('ParticipantsTable (computer)', () => {
  const html = renderToStaticMarkup(
    <ParticipantsTable rows={[row(booking(), member({ allergies: 'Arachidi' }), true)]} handlers={handlers} />,
  );
  it('un solo pulsante tessera con l\'id conservato, "Inserisci tessera" se va sistemata', () => {
    assert.equal(html.match(/id="btn-event-sync-card-bk1"/g)?.length, 1);
    assert.match(text(html), /Inserisci tessera/);
  });
  it('badge "Allergie" con icona', () => {
    assert.match(html, /<svg[^>]*>[\s\S]*?<\/svg>\s*Allergie/);
  });
  it('caparra pagata: aria-pressed e etichetta parlante; niente "✓"', () => {
    assert.match(html, /aria-pressed="true"[^>]*aria-label="Caparra 30,00\s€, pagata"|aria-label="Caparra 30,00\s€, pagata"[^>]*aria-pressed="true"/);
    assert.doesNotMatch(html, /✓/);
  });
  it('il nome apre la scheda ed è un pulsante; le azioni sono in "Altre azioni per Anna Rossi"', () => {
    assert.match(html, /<button[^>]*title="Anna Rossi"/);
    assert.match(html, /aria-label="Altre azioni per Anna Rossi"/);
  });
  it('tessera a posto → "Tessera ok"', () => {
    const ok = renderToStaticMarkup(<ParticipantsTable rows={[row(booking(), member())]} handlers={handlers} />);
    assert.match(text(ok), /Tessera ok/);
  });
  it('non in anagrafica → badge "Nuovo"', () => {
    const nuovo = renderToStaticMarkup(<ParticipantsTable rows={[row(booking(), undefined)]} handlers={handlers} />);
    assert.match(text(nuovo), /Nuovo/);
  });
});

describe('ParticipantList (telefono)', () => {
  const html = renderToStaticMarkup(
    <ParticipantList rows={[row(booking(), member({ photoConsent: false }), true)]} handlers={handlers} />,
  );
  it('"Caparra versata" per chi ha pagato solo la caparra', () => {
    assert.match(text(html), /Caparra versata/);
  });
  it('bisogni e tessera da sistemare con testo', () => {
    assert.match(text(html), /No foto/);
    assert.match(text(html), /Tessera da sistemare/);
  });
  it('nessun id del pulsante tessera (resta solo nella tabella)', () => {
    assert.doesNotMatch(html, /btn-event-sync-card-/);
  });
  it('ogni iscritto è un pulsante alto almeno 44 px', () => {
    assert.match(html, /<button[^>]*class="[^"]*min-h-11/);
  });
});

describe('ParticipantPanel (scheda)', () => {
  const render = (r: ParticipantView | null) =>
    renderToStaticMarkup(<ParticipantPanel row={r} eventName="Uscita" handlers={handlers} onClose={noop} />);

  it('telefono leggibile → link "Chiama"', () => {
    const html = render(row(booking(), member()));
    assert.match(html, /<a[^>]*href="tel:3331234567"[^>]*>[\s\S]*?Chiama/);
  });
  it('telefono "—" → niente "Chiama"', () => {
    assert.doesNotMatch(render(row(booking({ parentPhone: '—' }), member())), /Chiama/);
  });
  it('socio senza consenso foto → "Senza consenso foto"', () => {
    assert.match(text(render(row(booking(), member({ photoConsent: false })))), /Senza consenso foto/);
  });
  it('senza allergie → "Nessuna segnalazione"', () => {
    assert.match(text(render(row(booking(), member()))), /Nessuna segnalazione/);
  });
  it('sezioni nell\'ordine: bisogni, contatto, pagamento, tessera, altro', () => {
    const h3 = [...render(row(booking(), member())).matchAll(/<h3[^>]*>([^<]*)<\/h3>/g)].map((m) => m[1]);
    assert.deepEqual(h3, ['Bisogni speciali', 'Contatto', 'Pagamento', 'Tessera', 'Altro']);
  });
  it('caparra pagata: "Caparra pagata" premuto; saldo: "Segna saldo pagato"', () => {
    const html = render(row(booking(), member()));
    assert.match(html, /aria-pressed="true"[^>]*>[\s\S]*?Caparra pagata/);
    assert.match(text(html), /Segna saldo pagato/);
  });
  it('row null → nessun contenuto', () => {
    const html = render(null);
    assert.doesNotMatch(text(html), /Bisogni speciali|Chiama|Pagamento/);
  });
});

describe('ParticipantsSection', () => {
  const section = (rows: ParticipantView[], isDesktop: boolean) =>
    renderToStaticMarkup(
      <ParticipantsSection rows={rows} isDesktop={isDesktop} collected={130} pending={70} handlers={handlers} onAddBooking={noop} />,
    );
  it('intestazione con numero, incassati e in sospeso', () => {
    const html = section([row(booking(), member())], true);
    assert.match(html, /data-testid="events-participants"/);
    assert.match(text(html), /Iscritti \(1\)/);
    assert.match(text(html), /Incassati 130,00 € · In sospeso 70,00 €/);
  });
  it('computer → tabella; telefono → lista', () => {
    assert.match(section([row(booking(), member())], true), /<table/);
    assert.doesNotMatch(section([row(booking(), member())], false), /<table/);
  });
  it('nessun iscritto → stato vuoto con "Aggiungi iscritto"', () => {
    const html = section([], true);
    assert.match(text(html), /Nessun iscritto/);
    assert.match(text(html), /Aggiungi iscritto/);
    assert.doesNotMatch(html, /<table/);
  });
});

describe('WithdrawBookingDialog', () => {
  it('una scelta, non un "Sei sicuro?": Annulla, Tienili in cassa, Eliminali dalla cassa', async () => {
    const { WithdrawBookingDialog } = await import('./WithdrawBookingDialog');
    const html = renderToStaticMarkup(
      <WithdrawBookingDialog
        open
        childName="Anna Rossi"
        linkedCount={2}
        onKeepTransactions={noop}
        onDeleteTransactions={noop}
        onCancel={noop}
      />,
    );
    assert.match(text(html).replace(/&#x27;/g, "'"), /Ritirare l'iscrizione di Anna Rossi\?/);
    assert.match(text(html), /Ci sono 2 movimenti in cassa collegati\. Cosa vuoi fare\?/);
    const labels = [...html.matchAll(/<button[^>]*>([\s\S]*?)<\/button>/g)].map((m) => text(m[1]));
    assert.deepEqual(labels, ['Annulla', 'Tienili in cassa', 'Eliminali dalla cassa']);
    assert.doesNotMatch(html, /Sei sicur/i);
  });
});
