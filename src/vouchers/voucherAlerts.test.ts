import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { GiftVoucher } from '../types';
import { voucherNotifications } from './voucherAlerts';

// Pacchetto E-2 — avvisi in «Oggi» per i buoni regalo.

const TODAY = '2027-05-15';
const gv = (over: Partial<GiftVoucher> = {}): GiftVoucher => ({
  id: 'gv1',
  code: 'BR-2027-001',
  year: 2027,
  progressive: 1,
  issueDate: '2027-04-01',
  amount: 50,
  buyerName: 'Nonna Pina',
  beneficiaryMemberId: 'm1',
  beneficiaryName: 'Anna Rossi',
  status: 'attivo',
  uses: [],
  ...over,
});

describe('voucherNotifications', () => {
  it('nessun avviso per un buono attivo senza scadenza vicina', () => {
    assert.deepEqual(voucherNotifications([gv(), gv({ id: 'gv2', expiryDate: '2027-07-01' })], TODAY), []);
  });

  it('scade entro 30 giorni con credito residuo: avviso', () => {
    const [n] = voucherNotifications(
      [gv({ expiryDate: '2027-06-10', uses: [{ id: 'u', date: TODAY, amount: 20, description: 'x' }] })],
      TODAY,
    );
    assert.equal(n.id, 'notif-voucher-expiry-gv1');
    assert.equal(n.type, 'warning');
    assert.equal(n.category, 'pagamenti');
    assert.match(n.title, /BR-2027-001/);
    assert.match(n.description, /Anna Rossi/);
    assert.match(n.description, /30,00/);
    assert.match(n.description, /10\/06\/2027/);
  });

  it('scaduto da meno di 30 giorni con credito: avviso; da più di 30 no', () => {
    assert.equal(voucherNotifications([gv({ expiryDate: '2027-05-01' })], TODAY).length, 1);
    assert.equal(voucherNotifications([gv({ expiryDate: '2027-04-01' })], TODAY).length, 0);
  });

  it('usato del tutto o annullato: nessun avviso di scadenza', () => {
    const used = gv({ expiryDate: '2027-06-01', uses: [{ id: 'u', date: TODAY, amount: 50, description: 'x' }] });
    const cancelled = gv({ id: 'gv3', expiryDate: '2027-06-01', status: 'annullato', cancelReason: 'x' });
    assert.deepEqual(voucherNotifications([used, cancelled], TODAY), []);
  });

  it('in sospeso da più di 60 giorni: avviso per collegarlo a un socio', () => {
    const pending = gv({ beneficiaryMemberId: undefined, issueDate: '2027-03-01' });
    const [n] = voucherNotifications([pending], TODAY);
    assert.equal(n.id, 'notif-voucher-pending-gv1');
    assert.equal(n.type, 'info');
    assert.match(n.description, /Anna Rossi/);
    assert.equal(
      voucherNotifications([gv({ beneficiaryMemberId: undefined, issueDate: '2027-04-01' })], TODAY).length,
      0,
    );
  });
});

describe('generateSystemNotifications con i buoni regalo', () => {
  it('gli avvisi dei buoni arrivano in «Oggi»', async () => {
    const { generateSystemNotifications } = await import('../utils/notifications');
    const list = generateSystemNotifications(
      [],
      [],
      [],
      [],
      [],
      [],
      new Date(2027, 4, 15, 12),
      [],
      [],
      [],
      undefined,
      [],
      [],
      'strict',
      [],
      2027,
      undefined,
      [],
      [],
      [gv({ expiryDate: '2027-06-01' })],
    );
    assert.ok(list.some((n) => n.id === 'notif-voucher-expiry-gv1'));
  });
});
