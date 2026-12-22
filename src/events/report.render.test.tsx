import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { renderToStaticMarkup } from 'react-dom/server';
import type { CashTransaction, StaffMember } from '../types';
import { EventReport, type EventReportProps } from './EventReport';
import type { EventEconomics } from './EventSummary';

// Redesign tappa 2b-1d — Report economico dell'evento (EVE-14…19).

const text = (fragment: string): string =>
  fragment.replace(/<[^>]*>/g, ' ').replace(/&#x27;/g, "'").replace(/\s+/g, ' ').trim();
const noop = () => {};

const cost = { id: 'tx-c', date: '2027-04-10', description: 'Cambusa', category: 'Evento', method: 'Bonifico', expense: 45.5, relatedEventId: 'ev-1' } as CashTransaction;
const comp = { id: 'tx-s', date: '2027-04-12', description: 'Compenso', category: 'Staff', method: 'Contanti', expense: 80, staffId: 'st-1', relatedEventId: 'ev-1' } as CashTransaction;
const loose = { id: 'tx-l', date: '2027-04-01', description: 'Gas', category: 'Altro', method: 'Contanti', expense: 12 } as CashTransaction;
const giulia = { id: 'st-1', name: 'Giulia Guida', role: 'Guida' } as StaffMember;

const economics = (over: Partial<EventEconomics> = {}): EventEconomics => ({
  totalBookings: 3, confirmedCount: 3, bookingsCollected: 600, extraIncomeTotal: 0, totalCollected: 600,
  totalPending: 0, benchmarkCost: 45.5, totalSustainedCosts: 45.5, eventExpenseTransactions: [cost],
  eventStaffTransactions: [comp], totalStaffPaid: 80, reserveFund: 0, hasCustomReserve: false,
  netToDivide: 554.5, remainingStaffBudget: 474.5, actualAssociationRemainder: 474.5, targetStaff: 3,
  perStaffShare: 184.83, ...over,
});

const props = (over: Partial<EventReportProps> = {}): EventReportProps => ({
  economics: economics(), unlinkedExpenses: [loose], canLink: true, reserve: undefined, staff: [giulia],
  annualTotal: () => 380, onAddCost: noop, onLinkCost: noop, onRemoveTransaction: noop,
  onChangeReserve: noop, onOpenStaffPay: noop, onEditStaffPay: noop, ...over,
});

const labelFor = (html: string, id: string): string | undefined =>
  new RegExp(`<label[^>]*for="${id}"[^>]*>([^<]*)`).exec(html)?.[1];

describe('EventReport', () => {
  const html = renderToStaticMarkup(<EventReport {...props()} />);
  const plain = text(html);

  it('sezione aperta con il pulsante di oggi e tre parti in ordine', () => {
    assert.match(html, /data-testid="events-report"/);
    assert.match(html, /id="btn-toggle-event-economic-report"[^>]*aria-expanded="true"|aria-expanded="true"[^>]*id="btn-toggle-event-economic-report"/);
    const h4 = [...html.matchAll(/<h4[^>]*>([^<]*)<\/h4>/g)].map((m) => m[1]);
    assert.deepEqual(h4, ["Costi dell'evento", 'Fondo cassa', 'Compensi dello staff'].map((s) => s.replace("'", '&#x27;')));
  });

  it('ogni campo ha la sua etichetta e conserva il suo id', () => {
    assert.equal(labelFor(html, 'input-event-cost-description'), 'Descrizione');
    assert.equal(labelFor(html, 'input-event-cost-amount'), 'Importo (€)');
    assert.equal(labelFor(html, 'select-link-existing-cash-expense'), 'Collega un costo già in cassa');
    assert.equal(labelFor(html, 'input-event-reserve-fund'), 'Quota per il fondo cassa (€)');
    for (const id of ['btn-add-event-cost', 'btn-link-existing-cash-expense', 'btn-register-event-staff-comp']) {
      assert.match(html, new RegExp(`id="${id}"`));
    }
    assert.match(html, /<input[^>]*id="input-event-cost-amount"[^>]*inputMode="decimal"|<input[^>]*inputMode="decimal"[^>]*id="input-event-cost-amount"/);
  });

  it('liste con azioni che dicono su cosa agiscono', () => {
    assert.match(html, /aria-label="Scollega Cambusa dall&#x27;evento"/);
    assert.match(html, /aria-label="Elimina Cambusa dalla cassa"/);
    assert.match(html, /aria-label="Elimina il compenso di Giulia Guida"/);
    assert.match(html, /aria-label="Modifica il compenso di Giulia Guida"/);
    assert.match(plain, /Totale nell'anno 380,00\s€/);
    assert.match(plain, /10\/04\/2027/);
  });

  it('compensi: un pulsante che apre la scheda «Compenso», niente modulo qui (pacchetto E-3)', () => {
    assert.match(html, /id="btn-register-event-staff-comp"[^>]*>[\s\S]*?Registra compenso/);
    assert.doesNotMatch(html, /id="select-event-staff-worker"/);
    const over = text(renderToStaticMarkup(<EventReport {...props({ economics: economics({ remainingStaffBudget: -50 }) })} />));
    assert.match(over, /Compensi oltre il disponibile di 50,00\s€/);
  });

  it('senza collaboratori: una riga invece del modulo', () => {
    const none = renderToStaticMarkup(<EventReport {...props({ staff: [], economics: economics({ eventStaffTransactions: [] }) })} />);
    assert.match(text(none), /Nessun collaboratore: aggiungilo in Staff e compensi\./);
    assert.doesNotMatch(none, /id="btn-register-event-staff-comp"/);
  });

  it('netto negativo spiegato; liste vuote con la loro frase; niente da collegare → niente modulo', () => {
    const neg = renderToStaticMarkup(
      <EventReport
        {...props({
          unlinkedExpenses: [],
          economics: economics({ actualAssociationRemainder: -80, eventExpenseTransactions: [], eventStaffTransactions: [] }),
        })}
      />
    );
    assert.match(text(neg), /Le uscite superano le entrate di 80,00\s€/);
    assert.match(text(neg), /Nessun costo collegato all'evento\./);
    assert.match(text(neg), /Nessun compenso registrato per l'evento\./);
    assert.doesNotMatch(neg, /select-link-existing-cash-expense/);
  });

  it('nessun glifo ▾ ▴ e nessun "+ " davanti ai pulsanti', () => {
    assert.doesNotMatch(html, /[▾▴]/);
    assert.doesNotMatch(plain, /\+ [A-Z]/);
  });

  it('chiuso: solo intestazione', () => {
    const closed = renderToStaticMarkup(<EventReport {...props({ defaultOpen: false })} />);
    assert.match(closed, /aria-expanded="false"/);
    assert.match(text(closed), /Mostra report/);
    assert.doesNotMatch(closed, /input-event-cost-description/);
  });
});
