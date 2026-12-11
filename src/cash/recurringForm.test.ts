import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { RecurringExpensePlan } from '../types';
import { evaluateRecurringExpensePlans } from '../utils/recurringExpenses';
import {
  durationSummary,
  frequencyName,
  newRecurringForm,
  RECURRING_PRESETS,
  recurringFormTotal,
  recurringPlanFromForm,
  recurringTotals,
  unpaidTransactions,
  validateRecurring,
  withPreset,
} from './recurringForm';

// Redesign tappa 2b-2d — modulo "Nuova spesa ricorrente" (RIC-03) e riepilogo dei piani (RIC-01, 02).

describe('newRecurringForm', () => {
  it('parte come il modulo di oggi', () => {
    assert.deepEqual(newRecurringForm(2027), {
      title: '',
      amount: '',
      frequency: 'mensile',
      startDate: '2027-01-15',
      durationMode: 'numero_rate',
      installments: '6',
      endDate: '2027-06-30',
      category: 'Servizi esterni',
      method: 'Bonifico',
      registerNow: true,
    });
  });
});

describe('modelli', () => {
  it('quattro modelli, come oggi', () => {
    assert.deepEqual(Object.keys(RECURRING_PRESETS), ['sixMonths', 'bank', 'accountant', 'website']);
  });

  it('"rate per 6 mesi" compila titolo, 85,00 al mese, 6 rate, Acquisto Strumenti', () => {
    const v = withPreset(newRecurringForm(2027), 'sixMonths');
    assert.ok(v.title.length > 0);
    assert.equal(v.amount, '85,00');
    assert.equal(v.category, 'Acquisto Strumenti');
    assert.equal(v.frequency, 'mensile');
    assert.equal(v.durationMode, 'numero_rate');
    assert.equal(v.installments, '6');
    // Il resto resta com'era.
    assert.equal(v.startDate, '2027-01-15');
    assert.equal(v.method, 'Bonifico');
  });

  it('il commercialista è trimestrale e senza fine', () => {
    const v = withPreset(newRecurringForm(2027), 'accountant');
    assert.equal(v.amount, '150,00');
    assert.equal(v.frequency, 'trimestrale');
    assert.equal(v.durationMode, 'indeterminata');
  });
});

describe('validateRecurring', () => {
  const ok = { ...newRecurringForm(2027), title: 'Affitto magazzino', amount: '85,50' };

  it('modulo corretto: nessun errore', () => {
    assert.deepEqual(validateRecurring(ok), {});
  });

  it('descrizione vuota o di soli spazi', () => {
    assert.equal(validateRecurring({ ...ok, title: '   ' }).title, 'cash.recurring.errors.title');
  });

  for (const amount of ['', '0', 'abc', '-5']) {
    it(`importo "${amount}"`, () => {
      assert.equal(validateRecurring({ ...ok, amount }).amount, 'cash.recurring.errors.amount');
    });
  }

  it('prima scadenza non valida', () => {
    assert.equal(validateRecurring({ ...ok, startDate: '2027-02-30' }).startDate, 'cash.recurring.errors.startDate');
  });

  for (const installments of ['0', '121', '2,5', '']) {
    it(`numero di rate "${installments}"`, () => {
      assert.equal(validateRecurring({ ...ok, installments }).installments, 'cash.recurring.errors.installments');
    });
  }

  it('il numero di rate conta solo con la durata "numero di rate"', () => {
    assert.deepEqual(validateRecurring({ ...ok, durationMode: 'indeterminata', installments: '' }), {});
  });

  it('ultima scadenza prima della prima', () => {
    const v = { ...ok, durationMode: 'fino_a_data' as const, endDate: '2027-01-10' };
    assert.equal(validateRecurring(v).endDate, 'cash.recurring.errors.endDate');
    assert.deepEqual(validateRecurring({ ...v, endDate: '2027-01-15' }), {});
  });
});

describe('recurringPlanFromForm', () => {
  const base = { ...newRecurringForm(2027), title: '  Affitto magazzino ', amount: '85,50' };

  it('numero di rate: maxInstallments, niente data di fine', () => {
    assert.deepEqual(recurringPlanFromForm({ ...base, installments: '10' }), {
      title: 'Affitto magazzino',
      category: 'Servizi esterni',
      amount: 85.5,
      method: 'Bonifico',
      frequency: 'mensile',
      durationMode: 'numero_rate',
      startDate: '2027-01-15',
      maxInstallments: 10,
      endDate: undefined,
      active: true,
    });
  });

  it('fino a una data: endDate, niente numero di rate', () => {
    const plan = recurringPlanFromForm({ ...base, durationMode: 'fino_a_data', endDate: '2027-09-30' });
    assert.equal(plan.maxInstallments, undefined);
    assert.equal(plan.endDate, '2027-09-30');
  });

  it('senza fine: né rate né data', () => {
    const plan = recurringPlanFromForm({ ...base, durationMode: 'indeterminata' });
    assert.equal(plan.maxInstallments, undefined);
    assert.equal(plan.endDate, undefined);
  });
});

describe('recurringFormTotal', () => {
  it('importo per numero di rate, al centesimo', () => {
    assert.equal(recurringFormTotal({ ...newRecurringForm(2027), amount: '85,55', installments: '3' }), 256.65);
  });

  it('niente totale senza importo, con rate non valide o con altre durate', () => {
    assert.equal(recurringFormTotal(newRecurringForm(2027)), null);
    assert.equal(recurringFormTotal({ ...newRecurringForm(2027), amount: '10', installments: '0' }), null);
    assert.equal(recurringFormTotal({ ...newRecurringForm(2027), amount: '10', durationMode: 'indeterminata' }), null);
  });
});

describe('nomi leggibili', () => {
  it('ogni quanto', () => {
    assert.equal(frequencyName('mensile'), 'Ogni mese');
    assert.equal(frequencyName('trimestrale'), 'Ogni 3 mesi');
    assert.equal(frequencyName('annuale'), 'Ogni anno');
  });

  const plan = (over: Partial<RecurringExpensePlan>): RecurringExpensePlan => ({
    id: 'rec-1',
    title: 'Canone',
    category: 'Servizi esterni',
    amount: 10,
    method: 'Bonifico',
    frequency: 'mensile',
    durationMode: 'numero_rate',
    startDate: '2027-01-15',
    maxInstallments: 6,
    active: true,
    ...over,
  });

  it('durata', () => {
    assert.equal(durationSummary(plan({})), '6 rate');
    assert.equal(durationSummary(plan({ maxInstallments: 1 })), '1 rata');
    assert.equal(durationSummary(plan({ durationMode: 'fino_a_data', endDate: '2027-09-30' })), 'fino al 30/09/2027');
    assert.equal(durationSummary(plan({ durationMode: 'indeterminata' })), 'senza fine');
  });
});

describe('riepilogo dei piani', () => {
  const plans: RecurringExpensePlan[] = [
    {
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
    },
    {
      id: 'rec-2',
      title: 'Banca',
      category: 'Tasse e Formalità',
      amount: 12.5,
      method: 'Bonifico',
      frequency: 'semestrale',
      durationMode: 'indeterminata',
      startDate: '2027-01-31',
      active: true,
    },
  ];
  // La prima rata delle tende è già in cassa.
  const paid = [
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
  ] as never;
  const evaluated = evaluateRecurringExpensePlans(plans, paid, 2027);

  it("impegno, già registrate e da registrare dell'anno", () => {
    assert.deepEqual(recurringTotals(evaluated), { commitment: 280, paid: 85, remaining: 195, unpaidCount: 4 });
  });

  it('i movimenti di tutte le rate da registrare, piano per piano', () => {
    const txs = unpaidTransactions(evaluated);
    assert.equal(txs.length, 4);
    assert.deepEqual(
      txs.map((t) => [t.recurringPlanId, t.date, t.expense]),
      [
        ['rec-1', '2027-02-15', 85],
        ['rec-1', '2027-03-15', 85],
        ['rec-2', '2027-01-31', 12.5],
        ['rec-2', '2027-07-31', 12.5],
      ],
    );
  });
});
