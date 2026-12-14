import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { renderToStaticMarkup } from 'react-dom/server';
import { INITIAL_ASSOCIATION_PROFILE } from '../data/initialData';
import type { EventBooking, Member } from '../types';
import { DEFAULT_MEMBER_SORT } from '../members/registry';
import { CardsHeader, cardsMenuItems } from './CardsHeader';
import { CardsSummary } from './CardsSummary';
import { CardsFilterBar } from './CardsFilterBar';
import { CardsList, cardRowMenuItems, type CardRowHandlers } from './CardsList';
import { CardEditForm } from './CardEditForm';
import { NO_CARDS_FILTERS } from './cardsRegistry';
import { cardEditFormFor } from './cardEdit';

// Redesign tappa 2b-6a — pagina Tessere e rinnovi (scelte 2, 4–8).

const text = (fragment: string): string =>
  fragment
    .replace(/<[^>]*>/g, ' ')
    .replace(/&#x27;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim();
const noop = () => {};
const profile = { ...INITIAL_ASSOCIATION_PROFILE, activeYear: 2027, affiliation: 'Affiliata CSEN' };
const ref = new Date(2026, 11, 1);

const member = (id: string, childName: string, extra: Partial<Member> = {}): Member => ({
  id,
  childName,
  birthDate: '',
  birthPlace: '',
  group: '6-11',
  childFiscalCode: '',
  childAddress: '',
  parentName: 'Paola Rossi',
  parentFiscalCode: '',
  parentPhone: '',
  parentEmail: '',
  membershipCardNumber: '26X1',
  isPaid: true,
  cardIssueDate: '2026-01-10',
  expiryDate: '31/12/2027',
  cardValidityType: 'solare',
  insuranceType: 'Gold',
  photoConsent: true,
  allergies: '',
  notesConditions: '',
  formSignedAndArchived: false,
  confirmationEmailSent: true,
  ...extra,
});

const handlers: CardRowHandlers = { onRenew: noop, onEdit: noop, onDigitalCard: noop, onReceipt: noop };
const carlo = member('m3', 'Carlo Scaduto', {
  membershipCardNumber: '25X3',
  expiryDate: '31/12/2025',
  cardHistory: [
    {
      id: 'h1',
      cardNumber: '24X3',
      issueDate: '',
      expiryDate: '31/12/2024',
      validityType: 'solare',
      insuranceType: 'Gold',
    },
    {
      id: 'h2',
      cardNumber: '23X3',
      issueDate: '',
      expiryDate: '31/12/2023',
      validityType: 'solare',
      insuranceType: 'Gold',
    },
  ],
});
const dario = member('m4', 'Dario Nuovo', { membershipCardNumber: 'In attesa' });
const bookings = [
  { id: 'b1', eventId: 'e1', eventName: 'Campo', childName: 'Carlo Scaduto', confirmed: true },
  { id: 'b2', eventId: 'e2', eventName: 'Gita', memberId: 'm3', childName: 'C.', confirmed: true },
] as EventBooking[];

const list = (rows: Member[], isDesktop = true, total = rows.length) =>
  renderToStaticMarkup(
    <CardsList
      rows={rows}
      total={total}
      bookings={bookings}
      isDesktop={isDesktop}
      profile={profile}
      today={ref}
      limit={50}
      onShowMore={noop}
      handlers={handlers}
      onClearFilters={noop}
      onNewCard={noop}
    />,
  );

describe('testata e numeri', () => {
  it('"Nuova tessera" primaria e menu con modello della tessera digitale e anagrafica', () => {
    const html = renderToStaticMarkup(<CardsHeader onNewCard={noop} onOpenDesigner={noop} onOpenMembers={noop} />);
    assert.match(html, /id="btn-cards-new-card"[^>]*>.*Nuova tessera/);
    assert.match(html, /Altro/);
    assert.deepEqual(
      cardsMenuItems({ onNewCard: noop, onOpenDesigner: noop, onOpenMembers: noop }).map((i) => i.label),
      ['Modello della tessera digitale', "Vai all'anagrafica dei soci"],
    );
  });

  it('quattro numeri', () => {
    const body = text(
      renderToStaticMarkup(
        <CardsSummary stats={{ active: 2, total: 4, tessera365: 1, enrolledToRenew: 1, inactive: 1 }} />,
      ),
    );
    assert.match(body, /Attive e in regola 2 su 4/);
    assert.match(body, /Tessere 365 1/);
    assert.match(body, /Iscritti alle attività da rinnovare 1/);
    assert.match(body, /Non attivi quest'anno 1/);
  });
});

describe('filtri', () => {
  it('computer: ricerca, copertura, stato (con il totale) e ordine visibili', () => {
    const html = renderToStaticMarkup(
      <CardsFilterBar
        filters={{ ...NO_CARDS_FILTERS, status: 'toRenew' }}
        sort={DEFAULT_MEMBER_SORT}
        isDesktop
        coverages={[{ id: 'Gold', label: 'Oro' }]}
        total={250}
        onChange={noop}
        onSortChange={noop}
      />,
    );
    assert.match(html, /id="input-cards-search"/);
    assert.match(html, /id="select-cards-status"/);
    assert.match(html, /<option value="all">Tutte \(250\)/);
    assert.match(html, /<option value="toRenew" selected="">Da rinnovare/);
    assert.match(html, /<option value="Gold">Oro/);
    assert.match(text(html), /Togli i filtri/);
  });

  it('telefono: il resto sta dietro "Filtri (1)"', () => {
    const html = renderToStaticMarkup(
      <CardsFilterBar
        filters={{ ...NO_CARDS_FILTERS, coverage: 'Gold' }}
        sort={DEFAULT_MEMBER_SORT}
        isDesktop={false}
        coverages={[{ id: 'Gold', label: 'Oro' }]}
        total={3}
        onChange={noop}
        onSortChange={noop}
      />,
    );
    assert.match(text(html), /Filtri \(1\)/);
    assert.doesNotMatch(html, /id="select-cards-status"/);
  });
});

describe('elenco', () => {
  it('computer: tabella; "Rinnova" con numero, "Assegna numero" senza; iscritti e tessere precedenti', () => {
    const html = list([carlo, dario]);
    const body = text(html);
    assert.match(html, /<table/);
    assert.match(html, /id="btn-card-renew-m3"[^>]*aria-label="Rinnova la tessera di Carlo Scaduto"/);
    assert.match(html, /id="btn-card-assign-m4"[^>]*aria-label="Assegna il numero di tessera a Dario Nuovo"/);
    assert.doesNotMatch(html, /btn-card-renew-m4/);
    assert.match(html, /aria-label="Modifica la tessera di Carlo Scaduto"/);
    assert.match(body, /Iscritto a 2 attività/);
    assert.match(body, /2 tessere precedenti/);
    assert.match(body, /Scaduta/);
    assert.match(body, /Senza tessera/);
    assert.match(body, /Genitore: Paola Rossi/);
  });

  it('menu della riga: tessera digitale ed emetti ricevuta', () => {
    assert.deepEqual(
      cardRowMenuItems(carlo, handlers).map((i) => i.label),
      ['Tessera digitale', 'Emetti ricevuta'],
    );
    assert.deepEqual(
      cardRowMenuItems(carlo, { ...handlers, onDigitalCard: undefined }).map((i) => i.label),
      ['Emetti ricevuta'],
    );
  });

  it('telefono: lista senza tabella, con le stesse azioni', () => {
    const html = list([{ ...carlo, expiryDate: '2025-12-31' }], false);
    assert.doesNotMatch(html, /<table/);
    assert.match(html, /id="btn-card-renew-m3"/);
    assert.match(text(html), /25X3 · 31 dicembre 2025/);
  });

  it('vuoto: "Nessuna tessera" con "Nuova tessera"; filtri senza risultati con "Togli i filtri"', () => {
    assert.match(text(list([], true, 0)), /Nessuna tessera Aggiungi la prima tessera.*Nuova tessera/);
    assert.match(text(list([], true, 5)), /Nessuna tessera corrisponde ai filtri.*Togli i filtri/);
  });

  it('più di 50: "Mostra altri"', () => {
    const many = Array.from({ length: 51 }, (_, i) => member(`x${i}`, `Socio ${i}`));
    assert.match(text(list(many)), /50 di 51 Mostra altri 1/);
  });
});

describe('modifica tessera', () => {
  it('numero, copertura, data, formula, scadenza modificabile, archivia la precedente, incasso spento', () => {
    const html = renderToStaticMarkup(
      <CardEditForm
        member={carlo}
        initial={cardEditFormFor(carlo, profile, '2026-12-14')}
        cardTypes={[{ id: 'Gold' }]}
        profile={profile}
        onSubmit={noop}
        onCancel={noop}
      />,
    );
    const body = text(html);
    assert.match(body, /Genitore: Paola Rossi/);
    assert.match(html, /value="25X3"/);
    assert.match(html, /value="31\/12\/2025"/);
    assert.match(body, /Si ricalcola cambiando data o formula/);
    assert.match(body, /Archivia la tessera precedente \(25X3\) tra le tessere precedenti/);
    assert.match(body, /Registra l'incasso in cassa/);
    assert.doesNotMatch(body, /Quota tessera \(€\)/);
    assert.match(body, /Annulla Salva la tessera$/);
  });

  it('senza numero non propone di archiviare', () => {
    const none = member('m9', 'Ugo', { membershipCardNumber: '' });
    const html = renderToStaticMarkup(
      <CardEditForm
        member={none}
        initial={cardEditFormFor(none, profile, '2026-12-14')}
        cardTypes={[{ id: 'Gold' }]}
        profile={profile}
        onSubmit={noop}
        onCancel={noop}
      />,
    );
    assert.doesNotMatch(text(html), /Archivia/);
  });
});
