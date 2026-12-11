import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { AssociationProfile, Member } from '../types';
import { INITIAL_ASSOCIATION_PROFILE } from '../data/initialData';
import { formatCurrency } from '../i18n';
import {
  CASH_CATEGORIES,
  PAYMENT_METHODS,
  categoryName,
  methodName,
  newTransactionForm,
  savedMessage,
  shownAccountId,
  showAccountField,
  transactionFromForm,
  validateTransaction,
  withMethod,
  withType,
} from './transactionForm';

// Redesign tappa 2b-2a — Incasso rapido (spec §7.4 flusso 4, CAS-18): stesse regole del modulo di oggi.

const profile: AssociationProfile = { ...INITIAL_ASSOCIATION_PROFILE };
const withPaypalSource: AssociationProfile = { ...profile, paypalExpenseSourceAccount: 'conto-carta' };
const withCustom: AssociationProfile = {
  ...profile,
  customPaymentAccounts: [{ id: 'satispay', name: 'Satispay', initialBalance: 0 }],
};
const anna = { id: 'm-1', childName: 'Anna Rossi' } as Member;
const today = '2027-03-15';

describe('newTransactionForm', () => {
  it('al primo uso: Evento, Bonifico, data di oggi, campi vuoti', () => {
    assert.deepEqual(newTransactionForm('income', today), {
      type: 'income',
      date: today,
      amount: '',
      category: 'Evento',
      method: 'Bonifico',
      accountId: '',
      memberId: '',
      staffId: '',
      staffPaymentKind: 'compenso_sportivo',
      relatedEventId: '',
      description: '',
    });
  });

  it("ricorda categoria e canale dell'ultimo movimento", () => {
    const v = newTransactionForm('expense', today, { category: 'Staff', method: 'Contanti' });
    assert.equal(v.type, 'expense');
    assert.equal(v.category, 'Staff');
    assert.equal(v.method, 'Contanti');
  });

  it('le liste sono quelle di oggi, nello stesso ordine', () => {
    assert.equal(CASH_CATEGORIES.length, 13);
    assert.equal(CASH_CATEGORIES[0], 'Evento');
    assert.equal(CASH_CATEGORIES[12], 'Altro');
    assert.deepEqual([...PAYMENT_METHODS], ['Bonifico', 'Contanti', 'POS', 'Bancomat', 'Paypal', 'Pagam Online']);
  });

  it('nomi leggibili; una categoria personalizzata resta com’è', () => {
    assert.equal(categoryName('Bandi e Fondi Pubbl'), 'Bandi e fondi pubblici');
    assert.equal(categoryName('SummerCamp'), 'Summer camp');
    assert.equal(categoryName('Corsi di yoga'), 'Corsi di yoga');
    assert.equal(methodName('Pagam Online'), 'Pagamento online');
    assert.equal(methodName('POS'), 'POS / Carta');
  });
});

describe('conto PayPal (Review Focus 1)', () => {
  const base = newTransactionForm('income', today);

  it('Paypal su entrata → saldo PayPal', () => {
    assert.equal(withMethod(base, 'Paypal', withPaypalSource).accountId, 'paypal');
  });

  it('Paypal su uscita → conto delle uscite PayPal, altrimenti banca', () => {
    const exp = newTransactionForm('expense', today);
    assert.equal(withMethod(exp, 'Paypal', withPaypalSource).accountId, 'conto-carta');
    assert.equal(withMethod(exp, 'Paypal', profile).accountId, 'banca');
  });

  it('un altro canale azzera il conto', () => {
    const pp = withMethod(base, 'Paypal', profile);
    assert.equal(withMethod(pp, 'Contanti', profile).accountId, '');
  });

  it('Paypal e poi Uscita → conto delle uscite; di nuovo Entrata → paypal', () => {
    const pp = withMethod(base, 'Paypal', withPaypalSource);
    const exp = withType(pp, 'expense', withPaypalSource);
    assert.equal(exp.type, 'expense');
    assert.equal(exp.accountId, 'conto-carta');
    assert.equal(withType(exp, 'income', withPaypalSource).accountId, 'paypal');
  });

  it('cambiare tipo con un altro canale lascia il conto scelto', () => {
    const v = { ...base, method: 'Bonifico' as const, accountId: 'satispay' };
    assert.equal(withType(v, 'expense', withCustom).accountId, 'satispay');
  });
});

describe('campo Conto', () => {
  const base = newTransactionForm('income', today);

  it('compare con Paypal o con conti personalizzati', () => {
    assert.equal(showAccountField(base, profile), false);
    assert.equal(showAccountField(withMethod(base, 'Paypal', profile), profile), true);
    assert.equal(showAccountField(base, withCustom), true);
  });

  it('senza conto scelto il menu mostra quello che si userebbe', () => {
    assert.equal(shownAccountId({ ...base, method: 'Contanti' }, withCustom), 'cassa');
    assert.equal(shownAccountId(base, withCustom), 'banca');
    assert.equal(shownAccountId({ ...base, type: 'expense', method: 'Paypal' }, withPaypalSource), 'conto-carta');
    assert.equal(shownAccountId({ ...base, accountId: 'satispay' }, withCustom), 'satispay');
  });
});

describe('validateTransaction (Review Focus 2)', () => {
  const ok = { ...newTransactionForm('income', today), amount: '20,5', description: 'Quota Anna' };

  it('un movimento completo non ha errori', () => {
    assert.deepEqual(validateTransaction(ok), {});
  });

  it('importo vuoto, zero, negativo o non numerico → errore', () => {
    for (const amount of ['', 'abc', '0', '-5', '0,00']) {
      assert.equal(validateTransaction({ ...ok, amount }).amount, 'cash.errors.amount', amount);
    }
  });

  it('causale vuota o di soli spazi → errore', () => {
    assert.equal(validateTransaction({ ...ok, description: '   ' }).description, 'cash.errors.description');
  });

  it('data vuota o impossibile → errore', () => {
    assert.equal(validateTransaction({ ...ok, date: '' }).date, 'cash.errors.date');
    assert.equal(validateTransaction({ ...ok, date: '2027-02-30' }).date, 'cash.errors.date');
    assert.equal(validateTransaction({ ...ok, date: '2028-02-29' }).date, undefined);
  });
});

describe('transactionFromForm', () => {
  const ok = { ...newTransactionForm('income', today), amount: '20,5', description: '  Quota Anna  ' };

  it('incasso: stessi campi del modulo di oggi', () => {
    assert.deepEqual(transactionFromForm({ ...ok, memberId: 'm-1', relatedEventId: 'ev-1' }, [anna], profile), {
      date: today,
      category: 'Evento',
      method: 'Bonifico',
      accountId: undefined,
      memberId: 'm-1',
      relatedMemberName: 'Anna Rossi',
      staffId: undefined,
      staffPaymentKind: undefined,
      relatedEventId: 'ev-1',
      income: 20.5,
      expense: null,
      description: 'Quota Anna',
    });
  });

  it('spesa con "1.234,56": expense valorizzato, income null', () => {
    const tx = transactionFromForm({ ...ok, type: 'expense', amount: '1.234,56' }, [], profile);
    assert.equal(tx.income, null);
    assert.equal(tx.expense, 1234.56);
    assert.equal(tx.memberId, undefined);
    assert.equal(tx.relatedMemberName, undefined);
  });

  it('collaboratore e natura solo con la categoria Staff', () => {
    const staffed = { ...ok, type: 'expense' as const, staffId: 's-1', staffPaymentKind: 'rimborso_spese' as const };
    const other = transactionFromForm(staffed, [], profile);
    assert.equal(other.staffId, undefined);
    assert.equal(other.staffPaymentKind, undefined);
    const staff = transactionFromForm({ ...staffed, category: 'Staff' }, [], profile);
    assert.equal(staff.staffId, 's-1');
    assert.equal(staff.staffPaymentKind, 'rimborso_spese');
  });

  it('Paypal senza conto scelto: regola di oggi', () => {
    assert.equal(transactionFromForm({ ...ok, method: 'Paypal' }, [], profile).accountId, 'paypal');
    assert.equal(
      transactionFromForm({ ...ok, type: 'expense', method: 'Paypal' }, [], withPaypalSource).accountId,
      'conto-carta',
    );
    assert.equal(transactionFromForm({ ...ok, type: 'expense', method: 'Paypal' }, [], profile).accountId, 'banca');
  });

  it('conto scelto a mano: si salva quello', () => {
    assert.equal(transactionFromForm({ ...ok, accountId: 'satispay' }, [], withCustom).accountId, 'satispay');
  });
});

describe('savedMessage', () => {
  it('incasso e spesa con l’importo (formatCurrency usa lo spazio unificatore prima di €)', () => {
    assert.equal(formatCurrency(20.5).replace(/\s/g, ' '), '20,50 €');
    assert.equal(savedMessage({ income: 20.5, expense: null }), `Incasso di ${formatCurrency(20.5)} registrato`);
    assert.equal(savedMessage({ income: null, expense: 12 }), `Spesa di ${formatCurrency(12)} registrata`);
  });
});
