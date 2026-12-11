import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { renderToStaticMarkup } from 'react-dom/server';
import type { CashTransaction, DuplicateTransactionGroup, RecurringExpensePlan } from '../types';
import { evaluateRecurringExpensePlans } from '../utils/recurringExpenses';
import { RecurringPlanItem, RecurringSection, type RecurringSectionProps } from './RecurringSection';
import { RecurringPanel } from './RecurringPanel';
import { DuplicatesPanel, DuplicatesStatus, type DuplicatesPanelProps } from './DuplicatesPanel';
import { newRecurringForm } from './recurringForm';

// Redesign tappa 2b-2d — spese ricorrenti e finestra dei duplicati nel nuovo stile (scelte 24–30).

const text = (fragment: string): string =>
  fragment
    .replace(/<[^>]*>/g, ' ')
    .replace(/&#x27;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim();
const noop = () => {};
const attrOf = (html: string, id: string, name: string) =>
  new RegExp(`<[^>]*id="${id}"[^>]*\\s${name}="([^"]*)"`).exec(html)?.[1] ??
  new RegExp(`<[^>]*\\s${name}="([^"]*)"[^>]*id="${id}"`).exec(html)?.[1];

const tende: RecurringExpensePlan = {
  id: 'rec-1',
  title: 'Tende',
  category: 'Acquisto Strumenti',
  amount: 85,
  method: 'Bonifico',
  frequency: 'mensile',
  durationMode: 'numero_rate',
  startDate: '2027-01-15',
  maxInstallments: 3,
  active: true,
};
const paidFirst = [
  {
    id: 'tx-1',
    date: '2027-01-15',
    category: 'Acquisto Strumenti',
    income: null,
    expense: 85,
    method: 'Bonifico',
    description: 'Tende — Rata 1/3',
    recurringPlanId: 'rec-1',
    recurringOccurrenceDate: '2027-01-15',
    recurringInstallmentNumber: 1,
  },
] as CashTransaction[];
const evaluated = evaluateRecurringExpensePlans([tende], paidFirst, 2027);

const sectionProps = (over: Partial<RecurringSectionProps> = {}): RecurringSectionProps => ({
  year: 2027,
  evaluated,
  onAdd: noop,
  onRegister: noop,
  onRegisterAll: noop,
  onDelete: noop,
  ...over,
});

describe('RecurringSection', () => {
  it('chiuso: gli id di oggi, il riepilogo e le due azioni', () => {
    const html = renderToStaticMarkup(<RecurringSection {...sectionProps()} />);
    assert.match(html, /id="cashflow-recurring-expenses-panel"/);
    assert.equal(attrOf(html, 'btn-toggle-recurring-expenses-panel', 'aria-expanded'), 'false');
    const t = text(html);
    assert.match(t, /Spese ricorrenti/);
    assert.match(t, /1 piano · impegno 2027: 255,00\s€/);
    assert.match(html, /id="btn-open-new-recurring-expense"/);
    assert.match(text(html), /Registra tutte le rate \(2 · 170,00\s€\)/);
    assert.match(html, /id="btn-register-all-recurring-year"/);
    // Chiuso: niente elenco.
    assert.doesNotMatch(t, /Già registrate/);
    assert.doesNotMatch(html, /purple|font-bold/);
  });

  it('senza rate da registrare: niente "Registra tutte le rate"', () => {
    const allPaid = evaluateRecurringExpensePlans([{ ...tende, maxInstallments: 1 }], paidFirst, 2027);
    const html = renderToStaticMarkup(<RecurringSection {...sectionProps({ evaluated: allPaid })} />);
    assert.doesNotMatch(html, /btn-register-all-recurring-year/);
  });

  it('aperto: i tre totali e il piano', () => {
    const html = renderToStaticMarkup(<RecurringSection {...sectionProps({ defaultExpanded: true })} />);
    assert.equal(attrOf(html, 'btn-toggle-recurring-expenses-panel', 'aria-expanded'), 'true');
    const t = text(html);
    assert.match(t, /Impegno del 2027 255,00\s€/);
    assert.match(t, /Già registrate 85,00\s€/);
    assert.match(t, /Da registrare 170,00\s€ \(2 rate\)/);
    assert.match(t, /Tende/);
  });

  it('aperto e vuoto: "Nessuna spesa ricorrente nel 2027" con "Nuova spesa ricorrente"', () => {
    const html = renderToStaticMarkup(<RecurringSection {...sectionProps({ evaluated: [], defaultExpanded: true })} />);
    const t = text(html);
    assert.match(t, /Nessuna spesa ricorrente nel 2027/);
    assert.match(t, /0 piani/);
    assert.equal((t.match(/Nuova spesa ricorrente/g) || []).length, 2);
  });
});

describe('RecurringPlanItem', () => {
  const item = (calendarOpen = false) =>
    renderToStaticMarkup(
      <ul>
        <RecurringPlanItem ep={evaluated[0]} onRegister={noop} onDelete={noop} defaultCalendarOpen={calendarOpen} />
      </ul>,
    );

  it('importo a rata, ogni quanto, durata, nomi leggibili e avanzamento', () => {
    const html = item();
    const t = text(html);
    assert.match(t, /85,00\s€ a rata · Ogni mese · 3 rate/);
    assert.match(t, /Acquisto strumenti · Bonifico/);
    assert.match(t, /1 di 3 rate registrate/);
    assert.match(html, /role="progressbar"[^>]*aria-valuenow="33"/);
  });

  it('la prossima rata come azione; il resto nel menu', () => {
    const t = text(item());
    assert.match(t, /Registra la rata del 15\/02\/2027/);
    assert.match(item(), /aria-label="Altre azioni per Tende"/);
  });

  it('calendario chiuso; aperto mostra ogni scadenza con "Registrata" o "Registra"', () => {
    assert.match(item(), /aria-expanded="false"[^>]*>.*Calendario delle rate \(3\)/s);
    const html = item(true);
    const t = text(html);
    assert.match(t, /15\/01\/2027 Rata 1\/3 \(Gen 2027\) 85,00\s€ Registrata/);
    assert.match(html, /aria-label="Registra Rata 2\/3 \(Feb 2027\)"/);
    assert.match(html, /aria-label="Registra Rata 3\/3 \(Mar 2027\)"/);
  });

  it('tutte pagate: "Tutte le rate registrate"', () => {
    const allPaid = evaluateRecurringExpensePlans([{ ...tende, maxInstallments: 1 }], paidFirst, 2027)[0];
    const t = text(renderToStaticMarkup(<RecurringPlanItem ep={allPaid} onRegister={noop} onDelete={noop} />));
    assert.match(t, /Tutte le rate registrate/);
    assert.doesNotMatch(t, /Registra la rata/);
  });
});

describe('RecurringPanel', () => {
  const panel = (over = {}) =>
    renderToStaticMarkup(
      <RecurringPanel
        open
        year={2027}
        initial={{ ...newRecurringForm(2027), ...over }}
        onSubmit={noop}
        onClose={noop}
      />,
    );

  it('titolo, modelli e gli id di oggi', () => {
    const html = panel();
    const t = text(html);
    assert.match(t, /Nuova spesa ricorrente/);
    assert.match(t, /Modelli pronti/);
    assert.match(html, /id="preset-recurring-6-months"/);
    assert.match(t, /Canone della banca/);
    assert.match(t, /Commercialista/);
    assert.match(t, /Sito e PEC/);
    for (const id of [
      'input-recurring-title',
      'input-recurring-amount',
      'select-recurring-frequency',
      'input-recurring-installments',
    ]) {
      assert.match(html, new RegExp(`id="${id}"`), id);
    }
    assert.match(
      html,
      /id="btn-save-recurring-expense"[^>]*type="submit"|type="submit"[^>]*id="btn-save-recurring-expense"/,
    );
    assert.match(t, /Salva spesa ricorrente/);
  });

  it("l'importo accetta la virgola: campo di testo con tastierino decimale", () => {
    const html = panel();
    assert.match(
      html,
      /id="input-recurring-amount"[^>]*inputMode="decimal"|inputMode="decimal"[^>]*id="input-recurring-amount"/,
    );
  });

  it('ogni quanto con nomi brevi; tre scelte di durata', () => {
    const t = text(panel());
    assert.match(t, /Ogni mese Ogni 2 mesi Ogni 3 mesi Ogni 6 mesi Ogni anno/);
    assert.match(t, /Un numero di rate/);
    assert.match(t, /Fino a una data/);
    assert.match(t, /Senza fine/);
    assert.match(t, /Registra subito in cassa le rate del 2027/);
  });

  it('con "un numero di rate" il totale accanto; con "fino a una data" l\'ultima scadenza', () => {
    assert.match(text(panel({ amount: '85,50' })), /In tutto 513,00\s€/);
    const until = panel({ durationMode: 'fino_a_data' });
    assert.match(text(until), /Ultima scadenza/);
    assert.doesNotMatch(until, /input-recurring-installments/);
    assert.doesNotMatch(text(panel({ durationMode: 'indeterminata' })), /Ultima scadenza|Numero di rate/);
  });
});

const group: DuplicateTransactionGroup = {
  groupId: 'g-1',
  signature: 'sig-1',
  personName: 'Mario Rossi',
  direction: 'income',
  amount: 130,
  daysSpan: 9,
  originalTransaction: {
    id: 'tx-old',
    date: '2027-05-01',
    category: 'Evento',
    income: 130,
    expense: null,
    method: 'Bonifico',
    description: 'Caparra rifugio',
  },
  duplicateTransactions: [
    {
      id: 'tx-new',
      date: '2027-05-10',
      category: 'Evento',
      income: 130,
      expense: null,
      method: 'Bonifico',
      description: 'Saldo rifugio',
    },
  ],
} as DuplicateTransactionGroup;
group.allTransactions = [group.originalTransaction, ...group.duplicateTransactions];

const dupProps = (over: Partial<DuplicatesPanelProps> = {}): DuplicatesPanelProps => ({
  open: true,
  onClose: noop,
  groups: [group],
  onDeleteTransactions: () => null,
  onIgnoreGroupSignature: noop,
  onIgnoreAllGroups: noop,
  ignoredCount: 0,
  onResetIgnoredGroups: noop,
  mode: 'strict',
  onChangeMode: noop,
  ...over,
});

describe('DuplicatesPanel', () => {
  it("titolo con l'id di oggi e le tre modalità", () => {
    const html = renderToStaticMarkup(<DuplicatesPanel {...dupProps()} />);
    assert.match(html, /id="duplicate-modal-title"[^>]*>Possibili movimenti doppi</);
    assert.match(html, /aria-pressed="true"[^>]*>Entro 10 giorni</);
    assert.match(html, /aria-pressed="false"[^>]*>Solo lo stesso giorno</);
    assert.match(html, /aria-pressed="false"[^>]*>Spento</);
  });

  it('gli id dei comandi; i doppi suggeriti già scelti', () => {
    const html = renderToStaticMarkup(<DuplicatesPanel {...dupProps()} />);
    const t = text(html);
    assert.match(html, /id="btn-select-suggested-duplicates"/);
    assert.match(t, /Seleziona i doppi suggeriti \(1\)/);
    assert.match(html, /id="btn-select-all-group-rows"/);
    assert.match(t, /Seleziona tutte le righe \(2\)/);
    assert.match(html, /id="btn-ignore-all-duplicate-groups"/);
    assert.match(t, /Non sono doppi: ignora tutti \(1\)/);
    assert.match(html, /id="btn-delete-selected-duplicates"/);
    assert.match(t, /1 selezionato · 130,00\s€/);
    assert.match(t, /Elimina selezionati \(1\)/);
  });

  it('il gruppo: persona, importo col segno, giorni, "Da tenere" e "Possibile doppio"', () => {
    const t = text(renderToStaticMarkup(<DuplicatesPanel {...dupProps()} />));
    assert.match(t, /Mario Rossi \+130,00\s€ Entro 9 giorni/);
    assert.match(t, /Non è un doppio/);
    assert.match(t, /Da tenere Caparra rifugio 01\/05\/2027 · Evento · Bonifico/);
    assert.match(t, /Possibile doppio Saldo rifugio 10\/05\/2027/);
    const html = renderToStaticMarkup(<DuplicatesPanel {...dupProps()} />);
    assert.match(html, /aria-label="Elimina Saldo rifugio"/);
    assert.doesNotMatch(html, /amber|rose|emerald|font-bold|font-extrabold/);
  });

  it('vuoto: "Nessun movimento doppio" e "Ripristina 2 gruppi ignorati"', () => {
    const html = renderToStaticMarkup(<DuplicatesPanel {...dupProps({ groups: [], ignoredCount: 2 })} />);
    const t = text(html);
    assert.match(t, /Nessun movimento doppio/);
    assert.match(t, /Ripristina 2 gruppi ignorati/);
    assert.doesNotMatch(html, /btn-delete-selected-duplicates/);
  });

  it('con gruppi e ignorati: "Mostra 1 ignorato"', () => {
    const t = text(renderToStaticMarkup(<DuplicatesPanel {...dupProps({ ignoredCount: 1 })} />));
    assert.match(t, /Mostra 1 ignorato/);
  });

  it("l'esito dentro la finestra, con Annulla", () => {
    const html = renderToStaticMarkup(
      <DuplicatesStatus message="2 movimenti eliminati" onUndo={noop} onDismiss={noop} />,
    );
    assert.match(html, /role="status"/);
    assert.match(text(html), /2 movimenti eliminati Annulla/);
  });
});
