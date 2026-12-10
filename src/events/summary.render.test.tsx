import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { renderToStaticMarkup } from 'react-dom/server';
import type { CashTransaction } from '../types';
import { EventSummary, type EventEconomics } from './EventSummary';

// Redesign tappa 2b-1c — Riepilogo economico dell'evento (EVE-13).

const text = (fragment: string): string =>
  fragment.replace(/<[^>]*>/g, ' ').replace(/&#x27;/g, "'").replace(/\s+/g, ' ').trim();

const tx = (n: number): CashTransaction[] => Array.from({ length: n }, (_, i) => ({ id: `tx${i}` }) as CashTransaction);

const economics = (over: Partial<EventEconomics> = {}): EventEconomics => ({
  totalBookings: 3,
  confirmedCount: 3,
  bookingsCollected: 1200,
  extraIncomeTotal: 0,
  totalCollected: 1200,
  totalPending: 300,
  benchmarkCost: 400,
  totalSustainedCosts: 400,
  eventExpenseTransactions: tx(2),
  eventStaffTransactions: tx(1),
  totalStaffPaid: 250,
  reserveFund: 100,
  hasCustomReserve: true,
  netToDivide: 700,
  remainingStaffBudget: 450,
  actualAssociationRemainder: 550,
  targetStaff: 3,
  perStaffShare: 233.33,
  ...over,
});

describe('EventSummary', () => {
  const html = renderToStaticMarkup(<EventSummary economics={economics()} />);
  const plain = text(html);

  it('cinque riquadri con titolo e importo', () => {
    assert.match(html, /data-testid="events-summary"/);
    assert.match(plain, /Riepilogo economico/);
    assert.match(plain, /Incassato 1200,00\s€/);
    assert.match(plain, /Costi 400,00\s€/);
    assert.match(plain, /Fondo cassa 100,00\s€/);
    assert.match(plain, /Per lo staff 700,00\s€/);
    assert.match(plain, /Compensi staff 250,00\s€/);
    assert.equal((html.match(/<dt/g) ?? []).length, 5);
  });

  it('dettagli con i plurali giusti', () => {
    assert.match(plain, /3 iscritti confermati/);
    assert.match(plain, /2 movimenti in cassa/);
    assert.match(plain, /1 compenso registrato/);
    assert.match(plain, /Netto in cassa 550,00\s€/);
    assert.match(plain, /Erogati 250,00\s€ · Da assegnare 450,00\s€/);
    const one = text(renderToStaticMarkup(<EventSummary economics={economics({ confirmedCount: 1, eventExpenseTransactions: tx(1) })} />));
    assert.match(one, /1 iscritto confermato/);
    assert.match(one, /1 movimento in cassa/);
  });

  it('"Media" diventa la quota a testa per gli staff previsti', () => {
    assert.match(plain, /Quota a testa per 3 staff previsti: 233,33\s€/);
    assert.doesNotMatch(plain, /Media/);
  });

  it('compensi oltre il disponibile: avviso spiegato, nessun importo negativo', () => {
    const over = renderToStaticMarkup(<EventSummary economics={economics({ remainingStaffBudget: -50 })} />);
    assert.match(text(over), /Compensi oltre il disponibile di 50,00\s€/);
    assert.doesNotMatch(text(over), /-\s?50|−\s?50/);
    assert.doesNotMatch(text(over), /Da assegnare/);
    assert.match(over, /text-warning/);
  });
});
