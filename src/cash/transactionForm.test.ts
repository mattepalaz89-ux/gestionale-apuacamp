import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { AssociationProfile, CashTransaction, Member } from '../types';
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
  transactionFormFrom,
  transactionFromForm,
  transactionUpdatedFromForm,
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

// Redesign tappa 2b-2c — modifica di un movimento nello stesso pannello (scelta 20).

const saved: CashTransaction = {
  id: 'tx-9',
  date: '2027-05-15',
  category: 'Evento',
  method: 'Paypal',
  description: 'Quota rifugio',
  income: 12.5,
  expense: null,
  relatedEventId: 'ev-1',
  invoiceArchivedUrl: 'https://drive.google.com/file/d/x',
  invoiceFileName: 'fattura.pdf',
  recurringPlanId: 'rp-1',
  recurringInstallmentNumber: 2,
  receiptId: 'rc-1',
};

describe('transactionFormFrom', () => {
  it('un incasso diventa il modulo con l’importo scritto con la virgola', () => {
    const v = transactionFormFrom(saved, profile);
    assert.equal(v.type, 'income');
    assert.equal(v.amount, '12,5');
    assert.equal(v.date, '2027-05-15');
    assert.equal(v.category, 'Evento');
    assert.equal(v.method, 'Paypal');
    assert.equal(v.relatedEventId, 'ev-1');
    assert.equal(v.description, 'Quota rifugio');
    assert.equal(v.memberId, '');
    assert.equal(v.staffId, '');
    assert.equal(v.staffPaymentKind, 'compenso_sportivo');
  });

  it('PayPal senza conto salvato: il conto della regola di oggi', () => {
    assert.equal(transactionFormFrom(saved, profile).accountId, 'paypal');
    const spesa = { ...saved, income: null, expense: 30 };
    assert.equal(transactionFormFrom(spesa, profile).accountId, 'banca');
    assert.equal(transactionFormFrom(spesa, withPaypalSource).accountId, 'conto-carta');
    assert.equal(transactionFormFrom({ ...saved, method: 'Bonifico' }, profile).accountId, '');
    assert.equal(
      transactionFormFrom({ ...saved, method: 'Bonifico', accountId: 'satispay' }, withCustom).accountId,
      'satispay',
    );
  });

  it('una spesa: tipo, importo, socio e collaboratore', () => {
    const v = transactionFormFrom(
      {
        ...saved,
        method: 'Contanti',
        income: null,
        expense: 80,
        category: 'Staff',
        staffId: 's-1',
        staffPaymentKind: 'rimborso_spese',
        memberId: 'm-1',
      },
      profile,
    );
    assert.equal(v.type, 'expense');
    assert.equal(v.amount, '80');
    assert.equal(v.staffId, 's-1');
    assert.equal(v.staffPaymentKind, 'rimborso_spese');
    assert.equal(v.memberId, 'm-1');
  });

  it('una data scritta all’italiana diventa una data del modulo', () => {
    assert.equal(transactionFormFrom({ ...saved, date: '15/05/2027' }, profile).date, '2027-05-15');
  });
});

describe('transactionUpdatedFromForm', () => {
  it('cambia solo i campi del modulo: giustificativo, rata ricorrente e ricevuta restano', () => {
    const v = { ...transactionFormFrom(saved, profile), amount: '15', description: '  Quota rifugio Anna ' };
    const updated = transactionUpdatedFromForm(saved, v, [], profile);
    assert.deepEqual(updated, {
      ...saved,
      income: 15,
      expense: null,
      description: 'Quota rifugio Anna',
      accountId: 'paypal',
      memberId: undefined,
      relatedMemberName: undefined,
      staffId: undefined,
      staffPaymentKind: undefined,
    });
    assert.equal(updated.id, 'tx-9');
    assert.equal(updated.invoiceArchivedUrl, saved.invoiceArchivedUrl);
    assert.equal(updated.recurringPlanId, 'rp-1');
    assert.equal(updated.receiptId, 'rc-1');
  });

  it('il nome della persona resta se il socio non cambia (anche senza socio collegato)', () => {
    const imported = { ...saved, relatedMemberName: 'Mario Bianchi' };
    const kept = transactionUpdatedFromForm(imported, transactionFormFrom(imported, profile), [], profile);
    assert.equal(kept.relatedMemberName, 'Mario Bianchi');
    const removedMember = { ...saved, memberId: 'm-gone', relatedMemberName: 'Luca Verdi' };
    const stillKept = transactionUpdatedFromForm(
      removedMember,
      transactionFormFrom(removedMember, profile),
      [anna],
      profile,
    );
    assert.equal(stillKept.memberId, 'm-gone');
    assert.equal(stillKept.relatedMemberName, 'Luca Verdi');
  });

  it('cambiando il socio il nome segue il socio; togliendolo il nome sparisce', () => {
    const withMember = { ...saved, memberId: 'm-gone', relatedMemberName: 'Luca Verdi' };
    const v = transactionFormFrom(withMember, profile);
    assert.equal(
      transactionUpdatedFromForm(withMember, { ...v, memberId: 'm-1' }, [anna], profile).relatedMemberName,
      'Anna Rossi',
    );
    const cleared = transactionUpdatedFromForm(withMember, { ...v, memberId: '' }, [anna], profile);
    assert.equal(cleared.memberId, undefined);
    assert.equal(cleared.relatedMemberName, undefined);
  });

  it('da incasso a spesa: l’importo passa nelle uscite', () => {
    const v = { ...transactionFormFrom({ ...saved, method: 'Bonifico' }, profile), type: 'expense' as const };
    const updated = transactionUpdatedFromForm({ ...saved, method: 'Bonifico' }, v, [], profile);
    assert.equal(updated.income, null);
    assert.equal(updated.expense, 12.5);
  });
});
