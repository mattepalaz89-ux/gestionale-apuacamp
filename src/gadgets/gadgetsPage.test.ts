import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { AppState, GadgetItem, GadgetOrder, Member } from '../types';
import { createDefaultAppState, deleteGadgetOrderFromState } from '../utils/storage';
import {
  emptyOrderForm,
  filterOrders,
  linkedToOrder,
  markEmailSent,
  orderFormForGadget,
  orderFormForMember,
  orderFromForm,
  ordersFromRows,
  orderTotals,
  restoreGadgetOrder,
  toggleOrder,
  validateOrderForm,
} from './gadgetsPage';

const items: GadgetItem[] = [
  {
    id: 'g1',
    name: 'Maglietta',
    category: 'abbigliamento',
    unitPrice: 15,
    variants: 'Taglie: S, M, L',
    stockCount: 20,
  },
  { id: 'g2', name: 'Borraccia', category: 'accessori', unitPrice: 8.5, variants: 'Blu, Verde', stockCount: 5 },
];
const order = (over: Partial<GadgetOrder> = {}): GadgetOrder => ({
  id: 'o1',
  date: '2027-05-10',
  childName: 'Luca Rossi',
  parentName: 'Anna Rossi',
  parentEmail: 'anna@example.org',
  parentPhone: '333',
  gadgetId: 'g1',
  gadgetName: 'Maglietta',
  variant: 'M',
  quantity: 2,
  unitPrice: 15,
  totalPrice: 30,
  isPaid: false,
  isDelivered: false,
  paymentMethod: 'Bonifico',
  confirmationEmailSent: false,
  notes: '',
  ...over,
});

describe('filtri e totali', () => {
  const orders = [
    order(),
    order({ id: 'o2', childName: 'Marta Bianchi', isPaid: true, confirmationEmailSent: true, totalPrice: 8.5 }),
    order({ id: 'o3', childName: 'Piero', gadgetName: 'Borraccia', variant: 'Blu', isPaid: true, isDelivered: true }),
  ];
  it('filtri come prima: da pagare, da consegnare, email da inviare; ricerca su nome, genitore, articolo, variante', () => {
    assert.deepEqual(
      filterOrders(orders, 'UNPAID', '').map((o) => o.id),
      ['o1'],
    );
    assert.deepEqual(
      filterOrders(orders, 'UNDELIVERED', '').map((o) => o.id),
      ['o1', 'o2'],
    );
    assert.deepEqual(
      filterOrders(orders, 'EMAIL_PENDING', '').map((o) => o.id),
      ['o1', 'o3'],
    );
    assert.deepEqual(
      filterOrders(orders, 'ALL', 'blu').map((o) => o.id),
      ['o3'],
    );
    assert.deepEqual(
      filterOrders(orders, 'ALL', 'anna').map((o) => o.id),
      ['o1', 'o2', 'o3'],
    );
    assert.deepEqual(
      filterOrders(orders, 'ALL', '  marta ').map((o) => o.id),
      ['o2'],
    );
  });
  it('totali: ordini, da consegnare, incassati, da incassare, email da inviare, da pagare', () => {
    assert.deepEqual(orderTotals(orders), {
      count: 3,
      toDeliver: 2,
      collected: 38.5,
      pending: 30,
      emailPending: 2,
      unpaid: 1,
    });
  });
});

describe('modulo del nuovo ordine', () => {
  it('valori proposti: primo articolo con il suo prezzo, 1 pezzo, Bonifico, in Cassa con la data di oggi', () => {
    const f = emptyOrderForm(items, '2027-05-12');
    assert.equal(f.gadgetId, 'g1');
    assert.equal(f.unitPrice, '15');
    assert.equal(f.quantity, '1');
    assert.equal(f.paymentMethod, 'Bonifico');
    assert.equal(f.registerInCash, true);
    assert.equal(f.cashDate, '2027-05-12');
    assert.equal(f.isPaid, false);
  });
  it('scegliendo un socio si compilano nome, genitore, email e telefono; scegliendo un articolo il prezzo', () => {
    const m = { id: 'm1', childName: 'Luca Rossi', parentName: 'Anna Rossi', parentEmail: 'a@x.it', parentPhone: '33' };
    const f = orderFormForMember(emptyOrderForm(items, '2027-05-12'), m as Member);
    assert.deepEqual(
      [f.memberId, f.childName, f.parentName, f.parentEmail, f.parentPhone],
      ['m1', 'Luca Rossi', 'Anna Rossi', 'a@x.it', '33'],
    );
    const cleared = orderFormForMember(f, undefined);
    assert.equal(cleared.memberId, '');
    assert.equal(cleared.childName, 'Luca Rossi');
    assert.equal(orderFormForGadget(f, items[1]).unitPrice, '8.5');
  });
  it('errori: nome, articolo (catalogo vuoto), quantità intera da 1, prezzo valido anche 0, data se va in Cassa', () => {
    const f = { ...emptyOrderForm(items, '2027-05-12'), quantity: '0', unitPrice: 'x' };
    assert.deepEqual(validateOrderForm(f, items), {
      childName: 'gadgets.order.nameError',
      quantity: 'gadgets.order.quantityError',
      unitPrice: 'gadgets.order.priceError',
    });
    assert.deepEqual(validateOrderForm({ ...emptyOrderForm([], '2027-05-12'), childName: 'A' }, []), {
      gadgetId: 'gadgets.order.gadgetError',
      unitPrice: 'gadgets.order.priceError',
    });
    const paid = { ...emptyOrderForm(items, ''), childName: 'A', isPaid: true, cashDate: '' };
    assert.deepEqual(validateOrderForm(paid, items), { cashDate: 'gadgets.order.dateError' });
    assert.deepEqual(validateOrderForm({ ...paid, registerInCash: false }, items), {});
    assert.deepEqual(validateOrderForm({ ...paid, cashDate: '2027-05-01', unitPrice: '0', quantity: '1.5' }, items), {
      quantity: 'gadgets.order.quantityError',
    });
  });
  it('ordine dal modulo: totale, variante «Standard» se vuota, data, in Cassa solo se pagato', () => {
    const f = {
      ...emptyOrderForm(items, '2027-05-12'),
      childName: ' Luca ',
      quantity: '3',
      unitPrice: '12,5',
      notes: ' taglia grande ',
    };
    const { order: o, registerInCash } = orderFromForm(f, items, '2027-05-12');
    assert.equal(registerInCash, false);
    assert.deepEqual(
      [o.childName, o.gadgetName, o.variant, o.quantity, o.unitPrice, o.totalPrice, o.date, o.notes],
      ['Luca', 'Maglietta', 'Standard', 3, 12.5, 37.5, '2027-05-12', 'taglia grande'],
    );
    assert.equal(o.memberId, undefined);
    assert.equal(o.confirmationEmailSent, false);
    const paid = orderFromForm(
      { ...f, isPaid: true, cashDate: '2027-05-01', paymentMethod: 'POS' },
      items,
      '2027-05-12',
    );
    assert.equal(paid.registerInCash, true);
    assert.equal(paid.order.date, '2027-05-01');
    assert.equal(paid.order.paymentMethod, 'POS');
    const notCash = orderFromForm(
      { ...f, isPaid: true, registerInCash: false, cashDate: '2027-05-01' },
      items,
      '2027-05-12',
    );
    assert.equal(notCash.registerInCash, false);
    assert.equal(notCash.order.date, '2027-05-12');
  });
});

describe('righe', () => {
  it("pagato, consegnato, email inviata si invertono; l'email ricorda quando", () => {
    assert.equal(toggleOrder(order(), 'isPaid', 'T').isPaid, true);
    assert.equal(toggleOrder(order({ isDelivered: true }), 'isDelivered', 'T').isDelivered, false);
    const sent = toggleOrder(order(), 'confirmationEmailSent', '2027-05-12T10:00:00.000Z');
    assert.equal(sent.confirmationEmailSent, true);
    assert.equal(sent.confirmationEmailSentAt, '2027-05-12T10:00:00.000Z');
    const unsent = toggleOrder(sent, 'confirmationEmailSent', 'X');
    assert.equal(unsent.confirmationEmailSent, false);
    assert.equal(unsent.confirmationEmailSentAt, undefined);
    assert.equal(markEmailSent(order(), 'Y').confirmationEmailSentAt, 'Y');
  });
});

describe('elimina e «Annulla»', () => {
  const base = (): AppState => {
    const s = createDefaultAppState(2027);
    return {
      ...s,
      gadgetOrders: [order({ id: 'o0' }), order(), order({ id: 'o2' })],
      transactions: [
        {
          id: 't1',
          date: '2027-05-10',
          category: 'Gadget',
          income: 30,
          expense: null,
          method: 'Bonifico',
          description: 'G',
          gadgetOrderId: 'o1',
        },
        {
          id: 't2',
          date: '2027-05-10',
          category: 'Gadget',
          income: 30,
          expense: null,
          method: 'Bonifico',
          description: 'G',
          gadgetOrderId: 'o2',
        },
      ] as AppState['transactions'],
      receipts: [{ id: 'r1', gadgetOrderId: 'o1' }] as unknown as AppState['receipts'],
    };
  };
  it("rimette l'ordine al suo posto e ricollega solo movimenti e ricevute che erano suoi", () => {
    const s = base();
    const links = linkedToOrder(s, 'o1');
    assert.deepEqual(links, { transactionIds: ['t1'], receiptIds: ['r1'] });
    const deleted = deleteGadgetOrderFromState(s, 'o1');
    assert.equal(deleted.transactions[0].gadgetOrderId, undefined);
    const back = restoreGadgetOrder(deleted, order(), 1, links);
    assert.deepEqual(
      back.gadgetOrders.map((o) => o.id),
      ['o0', 'o1', 'o2'],
    );
    assert.equal(back.transactions[0].gadgetOrderId, 'o1');
    assert.equal(back.transactions[1].gadgetOrderId, 'o2');
    assert.equal(back.receipts[0].gadgetOrderId, 'o1');
    // Già presente (es. doppio «Annulla»): nulla cambia.
    assert.equal(restoreGadgetOrder(back, order(), 1, links), back);
  });
  it("un movimento ricollegato nel frattempo a un altro ordine resta dov'è", () => {
    const s = base();
    const links = linkedToOrder(s, 'o1');
    const deleted = deleteGadgetOrderFromState(s, 'o1');
    deleted.transactions[0] = { ...deleted.transactions[0], gadgetOrderId: 'o9' };
    const back = restoreGadgetOrder(deleted, order(), 1, links);
    assert.equal(back.transactions[0].gadgetOrderId, 'o9');
  });
});

describe('importazione da Excel o CSV (come prima)', () => {
  const header = [
    'Data',
    'Nome',
    'Genitore',
    'Email',
    'Telefono',
    'Articolo',
    'Variante',
    'Qta',
    'Prezzo',
    'Pagato',
    'Consegnato',
    'Metodo',
    'Note',
  ];
  let n = 0;
  const makeId = () => `go-imp-${++n}`;
  it('salta intestazione, righe vuote ed esempi; legge quantità, prezzo con la virgola, SI/TRUE, metodo', () => {
    const rows = [
      header,
      ['15/05/2027', 'Luca', 'Anna', 'a@x.it', '33', 'Felpa', 'M', '2', '12,5', 'si', 'TRUE', 'contanti', 'nota'],
      ['', 'Esempio Mario', '', '', '', '', '', '', '', '', '', '', ''],
      ['', '', '', '', '', '', '', '', '', '', '', '', ''],
      ['', 'Marta'],
    ];
    const out = ordersFromRows(rows, items, 2027, makeId, '2027-05-12');
    assert.equal(out.length, 2);
    const [a, b] = out;
    assert.deepEqual(
      [
        a.date,
        a.childName,
        a.gadgetName,
        a.variant,
        a.quantity,
        a.unitPrice,
        a.totalPrice,
        a.isPaid,
        a.isDelivered,
        a.paymentMethod,
        a.notes,
        a.gadgetId,
      ],
      ['2027-05-15', 'Luca', 'Felpa', 'M', 2, 12.5, 25, true, true, 'Contanti', 'nota', 'g1'],
    );
    assert.deepEqual(
      [b.date, b.childName, b.gadgetName, b.variant, b.quantity, b.unitPrice, b.isPaid, b.paymentMethod],
      ['2027-05-12', 'Marta', 'Maglietta Associativa', 'Standard', 1, 15, false, 'Bonifico'],
    );
    assert.equal(b.confirmationEmailSent, false);
  });
  it('solo intestazione o file vuoto: nessun ordine', () => {
    assert.deepEqual(ordersFromRows([header], items, 2027, makeId, '2027-05-12'), []);
    assert.deepEqual(ordersFromRows([], items, 2027, makeId, '2027-05-12'), []);
  });
});
