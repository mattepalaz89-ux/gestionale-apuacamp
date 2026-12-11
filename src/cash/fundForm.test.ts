import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { ArchivedFiscalYear, AssociationProfile, CashTransaction } from '../types';
import { INITIAL_ASSOCIATION_PROFILE } from '../data/initialData';
import {
  accountsWithMovements,
  fundFormFrom,
  fundFormTotal,
  fundsFromForm,
  previousYearClosing,
  validateFund,
  withMainZero,
  withPreviousYear,
  type FundFormValues,
} from './fundForm';

// Redesign tappa 2b-2b — "Fondo iniziale e conti" (CAS-15): stessi valori salvati della finestra di oggi.

const profile: AssociationProfile = {
  ...INITIAL_ASSOCIATION_PROFILE,
  activeYear: 2027,
  initialFundPaypal: 12.5,
  customPaymentAccounts: [{ id: 'acc-1', name: 'Carta prepagata', initialBalance: 30 }],
};

const form = (over: Partial<FundFormValues> = {}): FundFormValues => ({
  bank: '1000',
  cash: '100',
  paypal: '0',
  accounts: [],
  ...over,
});

describe('fundFormFrom', () => {
  it('parte dai valori salvati, con la virgola', () => {
    assert.deepEqual(fundFormFrom(1250.5, 80, profile), {
      bank: '1250,5',
      cash: '80',
      paypal: '12,5',
      accounts: [{ id: 'acc-1', name: 'Carta prepagata', balance: '30' }],
    });
  });

  it('senza PayPal né conti personalizzati: PayPal 0 e nessuna riga', () => {
    const plain = { ...profile, initialFundPaypal: undefined, customPaymentAccounts: undefined };
    assert.deepEqual(fundFormFrom(0, 0, plain), { bank: '0', cash: '0', paypal: '0', accounts: [] });
  });
});

describe('validateFund', () => {
  it('accetta "1.250,50", "-30" (conto in rosso) e il campo vuoto (= 0)', () => {
    assert.deepEqual(validateFund(form({ bank: '1.250,50', cash: '-30', paypal: '' })), {});
  });

  it('rifiuta un importo che non è un numero, campo per campo', () => {
    assert.deepEqual(validateFund(form({ bank: 'abc', paypal: 'dieci' })), {
      bank: 'cash.fund.errors.amount',
      paypal: 'cash.fund.errors.amount',
    });
  });

  it('un conto personalizzato vuole un nome; il suo fondo segue le stesse regole', () => {
    const v = form({
      accounts: [
        { id: 'a', name: '   ', balance: '10' },
        { id: 'b', name: 'Satispay', balance: 'x' },
      ],
    });
    assert.deepEqual(validateFund(v), {
      'name:a': 'cash.fund.errors.accountName',
      'balance:b': 'cash.fund.errors.amount',
    });
  });
});

describe('fundsFromForm', () => {
  it('stessi campi di oggi: totale = somma dei conti, arrotondato al centesimo', () => {
    const v = form({
      bank: '1.250,50',
      cash: '0,10',
      paypal: '0,20',
      accounts: [{ id: 'acc-1', name: '  Carta prepagata ', balance: '30' }],
    });
    assert.deepEqual(fundsFromForm(v), {
      initialFund: 1280.8,
      initialFundBank: 1250.5,
      initialFundCash: 0.1,
      initialFundPaypal: 0.2,
      customPaymentAccounts: [{ id: 'acc-1', name: 'Carta prepagata', initialBalance: 30 }],
    });
  });

  it('campi vuoti valgono 0', () => {
    assert.equal(fundsFromForm(form({ bank: '', cash: '', paypal: '' })).initialFund, 0);
  });
});

describe('fundFormTotal', () => {
  it('si aggiorna mentre scrivi; un campo non valido conta 0', () => {
    assert.equal(
      fundFormTotal(form({ bank: '1.000,25', cash: 'abc', accounts: [{ id: 'a', name: 'X', balance: '-0,25' }] })),
      1000,
    );
  });
});

describe("saldi finali dell'anno precedente", () => {
  const archive = (year: number) =>
    ({
      year,
      summary: { finalTotalBalance: 1530, finalBankBalance: 1200, finalCashBalance: 300, finalPaypalBalance: 30 },
    }) as unknown as ArchivedFiscalYear;

  it("si usano solo se c'è l'archivio dell'anno prima di quello attivo", () => {
    assert.deepEqual(previousYearClosing([archive(2025), archive(2026)], 2027), {
      year: 2026,
      bank: 1200,
      cash: 300,
      paypal: 30,
      total: 1530,
    });
    assert.equal(previousYearClosing([archive(2025)], 2027), null);
    assert.equal(previousYearClosing(undefined, 2027), null);
  });

  it('PayPal mancante negli archivi vecchi vale 0', () => {
    const old = {
      year: 2026,
      summary: { finalTotalBalance: 10, finalBankBalance: 10, finalCashBalance: 0 },
    } as unknown as ArchivedFiscalYear;
    assert.equal(previousYearClosing([old], 2027)?.paypal, 0);
  });

  it('riempie banca, PayPal e contanti e lascia i conti personalizzati (come oggi)', () => {
    const accounts = [{ id: 'a', name: 'X', balance: '5' }];
    const closing = previousYearClosing([archive(2026)], 2027)!;
    assert.deepEqual(withPreviousYear(form({ accounts }), closing), {
      bank: '1200',
      cash: '300',
      paypal: '30',
      accounts,
    });
  });
});

describe('withMainZero', () => {
  it('mette a zero banca, PayPal e contanti, non i conti personalizzati (come "Azzera a € 0,00")', () => {
    const accounts = [{ id: 'a', name: 'X', balance: '5' }];
    assert.deepEqual(withMainZero(form({ paypal: '7', accounts })), { bank: '0', cash: '0', paypal: '0', accounts });
  });
});

describe('accountsWithMovements', () => {
  it('raccoglie i conti usati dai movimenti', () => {
    const txs = [{ accountId: 'acc-1' }, { accountId: undefined }, { accountId: 'cassa' }] as CashTransaction[];
    assert.deepEqual([...accountsWithMovements(txs)].sort(), ['acc-1', 'cassa']);
  });
});
