import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { renderToStaticMarkup } from 'react-dom/server';
import { INITIAL_ASSOCIATION_PROFILE } from '../data/initialData';
import type { CashTransaction, EventItem } from '../types';
import { LedgerSection as Ledger, ledgerMenuItems, type LedgerProps, type LedgerRowHandlers } from './LedgerSection';
import { LedgerFilterBar as LedgerFiltersBar } from './LedgerFilterBar';
import { NO_FILTERS } from './ledger';
import { TransactionPanel } from './TransactionPanel';
import { transactionFormFrom } from './transactionForm';

// Redesign tappa 2b-2c — movimenti della Cassa: filtri, tabella, lista, selezione, modifica (scelte 17–23).

const text = (fragment: string): string =>
  fragment
    .replace(/<[^>]*>/g, ' ')
    .replace(/&#x27;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim();
const noop = () => {};
const profile = { ...INITIAL_ASSOCIATION_PROFILE, activeYear: 2027 };
const events = [{ id: 'ev-1', name: 'Rifugio', date: '2027-05-15' }] as EventItem[];

const income: CashTransaction = {
  id: 'tx-1',
  date: '2027-05-15',
  category: 'SummerCamp',
  method: 'Pagam Online',
  description: 'Quota rifugio',
  income: 120,
  expense: null,
  relatedEventId: 'ev-1',
  relatedMemberName: 'Anna Rossi',
  invoiceArchivedUrl: 'https://drive.google.com/file/d/x/view',
};
const expense: CashTransaction = {
  id: 'tx-2',
  date: '2027-04-02',
  category: 'Tasse e Formalità',
  method: 'Contanti',
  description: 'Bollo',
  income: null,
  expense: 16,
  recurringPlanId: 'rp-1',
  recurringInstallmentNumber: 3,
};

const handlers: LedgerRowHandlers = {
  onEdit: noop,
  onAssociateEvent: noop,
  onReceipt: noop,
  onUploadInvoice: noop,
  onDelete: noop,
};

const ledgerProps = (over: Partial<LedgerProps> = {}): LedgerProps => ({
  year: 2027,
  total: 2,
  rows: [income, expense],
  events,
  isDesktop: true,
  filters: NO_FILTERS,
  sort: { field: 'date', dir: 'desc' },
  onFiltersChange: noop,
  onSortChange: noop,
  selected: new Set(),
  onToggleRow: noop,
  onToggleAllShown: noop,
  onClearSelection: noop,
  onDeleteSelected: noop,
  duplicateIds: new Set(),
  onOpenDuplicates: noop,
  handlers,
  onAddIncome: noop,
  ...over,
});
const ledger = (over: Partial<LedgerProps> = {}) => renderToStaticMarkup(<Ledger {...ledgerProps(over)} />);

describe('Ledger su computer (tabella)', () => {
  it('titolo, quanti ne mostra e i totali dei mostrati', () => {
    const html = ledger({ total: 5 });
    assert.match(html, /<h2[^>]*>Movimenti<\/h2>/);
    assert.match(text(html), /2 di 5/);
    assert.match(text(html), /Entrate \+120,00\s€ · Uscite −16,00\s€/);
  });

  it('intestazioni che ordinano, con aria-sort solo sulla colonna ordinata', () => {
    const html = ledger({ sort: { field: 'description', dir: 'asc' } });
    assert.match(html, /<th[^>]*aria-sort="ascending"[^>]*>[\s\S]*?Causale/);
    assert.equal((html.match(/aria-sort=/g) || []).length, 1);
    for (const col of ['Data', 'Categoria', 'Canale', 'Entrata', 'Uscita']) {
      assert.match(html, new RegExp(`<button[^>]*>[\\s\\S]*?${col}[\\s\\S]*?</button>`));
    }
    assert.match(ledger(), /<th[^>]*aria-sort="descending"[^>]*>[\s\S]*?Data/);
  });

  it('date e nomi leggibili, etichette nella causale, importi con il segno', () => {
    const html = ledger({ duplicateIds: new Set(['tx-2']) });
    const t = text(html);
    assert.match(t, /15\/05\/2027 Summer camp Quota rifugio/);
    assert.match(t, /Pagamento online/);
    assert.match(t, /Tasse e formalità/);
    assert.match(t, /Evento: Rifugio/);
    assert.match(t, /Anna Rossi/);
    assert.match(html, /href="https:\/\/drive\.google\.com\/file\/d\/x\/view"[^>]*target="_blank"/);
    assert.match(t, /Giustificativo su Drive/);
    assert.match(t, /Spesa ricorrente #3/);
    assert.match(html, /<button[^>]*>[\s\S]*?Possibile doppio/);
    assert.match(t, /\+120,00\s€/);
    assert.match(t, /−16,00\s€/);
    assert.doesNotMatch(html, /2027-05-15</);
  });

  it('selezione: caselle con gli id di oggi', () => {
    const html = ledger({ selected: new Set(['tx-1']) });
    assert.match(html, /id="checkbox-cashflow-select-all"/);
    assert.match(
      html,
      /aria-label="Seleziona Quota rifugio"[^>]*checked|checked[^>]*aria-label="Seleziona Quota rifugio"/,
    );
  });

  it('"Modifica" visibile e il menu "Altre azioni" per ogni riga', () => {
    const html = ledger();
    assert.match(html, /aria-label="Modifica Quota rifugio"/);
    assert.match(html, /aria-label="Altre azioni per Bollo"/);
  });
});

describe('Ledger su telefono (lista)', () => {
  it('casella, causale, data · categoria · canale e importo col segno; niente tabella', () => {
    const html = ledger({ isDesktop: false });
    assert.doesNotMatch(html, /<table/);
    assert.match(html, /<ul/);
    const t = text(html);
    assert.match(t, /Quota rifugio 15\/05\/2027 · Summer camp · /);
    assert.match(t, /\+120,00\s€/);
    assert.match(t, /−16,00\s€/);
    assert.match(
      html,
      /type="checkbox"[^>]*aria-label="Seleziona Bollo"|aria-label="Seleziona Bollo"[^>]*type="checkbox"/,
    );
    assert.match(html, /aria-label="Altre azioni per Quota rifugio"/);
  });
});

describe('Ledger vuoto', () => {
  it('nessun movimento nell’anno: "Registra incasso"', () => {
    const t = text(ledger({ rows: [], total: 0 }));
    assert.match(t, /Nessun movimento nel 2027/);
    assert.match(t, /Registra incasso/);
  });

  it('nessun movimento con i filtri: "Togli i filtri"', () => {
    const html = ledger({ rows: [], total: 4, filters: { ...NO_FILTERS, search: 'zzz' } });
    const t = text(html);
    assert.match(t, /Nessun movimento con questi filtri/);
    assert.match(html, /<button[^>]*>[\s\S]*?Togli i filtri/);
  });
});

describe('barra della selezione', () => {
  it('quanti, "Seleziona tutti i {m} mostrati", "Deseleziona", "Elimina selezionati"', () => {
    const html = ledger({ selected: new Set(['tx-1']) });
    assert.match(html, /id="cashflow-bulk-selection-bar"/);
    const t = text(html);
    assert.match(t, /1 selezionato/);
    assert.match(html, /id="btn-cashflow-select-all-filtered"[^>]*>[\s\S]*?Seleziona tutti i 2 mostrati/);
    assert.match(t, /Deseleziona/);
    assert.match(html, /id="btn-cashflow-bulk-delete-selected"[^>]*>[\s\S]*?Elimina selezionati \(1\)/);
  });

  it('tutti selezionati: niente "Seleziona tutti"; nessuno: niente barra', () => {
    const all = ledger({ selected: new Set(['tx-1', 'tx-2']) });
    assert.match(text(all), /2 selezionati/);
    assert.doesNotMatch(all, /btn-cashflow-select-all-filtered/);
    assert.doesNotMatch(ledger(), /cashflow-bulk-selection-bar/);
  });
});

describe('menu della riga', () => {
  it('entrata: ricevuta, evento, giustificativo, elimina (in rosso)', () => {
    const items = ledgerMenuItems(income, handlers, { withEdit: false, hasEvents: true });
    assert.deepEqual(
      items.map((i) => i.label),
      ['Emetti ricevuta', 'Associa a un evento', 'Carica giustificativo su Drive', 'Elimina'],
    );
    assert.equal(items.at(-1)?.tone, 'danger');
  });

  it('uscita: niente ricevuta; senza eventi niente "Associa"; sul telefono "Modifica" in cima', () => {
    assert.deepEqual(
      ledgerMenuItems(expense, handlers, { withEdit: true, hasEvents: false }).map((i) => i.label),
      ['Modifica', 'Carica giustificativo su Drive', 'Elimina'],
    );
  });
});

describe('LedgerFilters', () => {
  const bar = (over: Partial<Parameters<typeof LedgerFiltersBar>[0]> = {}) =>
    renderToStaticMarkup(
      <LedgerFiltersBar
        filters={NO_FILTERS}
        sort={{ field: 'date', dir: 'desc' }}
        isDesktop
        onChange={noop}
        onSortChange={noop}
        {...over}
      />,
    );

  it('su computer: ricerca, categoria, canale, tipo e le 16 scelte di "Ordina"', () => {
    const html = bar();
    assert.match(html, /type="search"/);
    assert.match(html, /Tutte le categorie/);
    assert.match(html, /Tutti i canali/);
    assert.match(html, /aria-pressed="true"[^>]*>Tutti</);
    assert.match(html, /aria-pressed="false"[^>]*>Entrate</);
    assert.match(html, /id="select-cashflow-sort"/);
    assert.equal((html.match(/<option value="[a-z]+:(asc|desc)"/g) || []).length, 16);
    assert.match(html, /Data, dal più recente/);
    assert.doesNotMatch(html, /Togli i filtri/);
  });

  it('con un filtro: "Togli i filtri"', () => {
    assert.match(bar({ filters: { ...NO_FILTERS, type: 'EXPENSE' } }), /Togli i filtri/);
  });

  it('su telefono: ricerca visibile, il resto dietro "Filtri (n)"', () => {
    const html = bar({ isDesktop: false, filters: { ...NO_FILTERS, category: 'Staff', method: 'POS' } });
    assert.match(html, /type="search"/);
    assert.match(html, /aria-expanded="false"[^>]*>[\s\S]*?Filtri \(2\)/);
    assert.doesNotMatch(html, /select-cashflow-sort/);
  });
});

describe('TransactionPanel in modifica', () => {
  const html = renderToStaticMarkup(
    <TransactionPanel
      open
      mode="edit"
      initialDetailsOpen
      initial={transactionFormFrom(income, profile)}
      today="2027-06-01"
      profile={profile}
      members={[]}
      staff={[]}
      events={events}
      onSubmit={noop}
      onClose={noop}
    />,
  );

  it('titolo "Modifica movimento", "Salva modifiche" e gli id di oggi', () => {
    assert.match(text(html), /Modifica movimento/);
    assert.match(html, /id="btn-cashflow-save-edit"[^>]*>[\s\S]*?Salva modifiche/);
    for (const id of [
      'input-cashflow-edit-date',
      'input-cashflow-edit-amount',
      'input-cashflow-edit-description',
      'select-cashflow-edit-event',
    ]) {
      assert.match(html, new RegExp(`id="${id}"`));
    }
    assert.doesNotMatch(html, /input-cashflow-new-amount|select-cashflow-new-event/);
    assert.match(html, /value="120"/);
  });

  it('un socio non più in elenco resta scelto e si dice', () => {
    const gone = renderToStaticMarkup(
      <TransactionPanel
        open
        mode="edit"
        initialDetailsOpen
        initial={{ ...transactionFormFrom(income, profile), memberId: 'm-gone' }}
        today="2027-06-01"
        profile={profile}
        members={[]}
        staff={[]}
        events={events}
        onSubmit={noop}
        onClose={noop}
      />,
    );
    assert.match(gone, /<option value="m-gone"[^>]*>Socio non più in elenco/);
  });
});
