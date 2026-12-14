// Patch S-1: due dispositivi che emettono una ricevuta insieme possono darle lo stesso numero: va segnalato in "Oggi".
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { IssuedReceipt } from '../types';
import { generateSystemNotifications } from './notifications';

const rc = (id: string, number: string, payerName: string): IssuedReceipt =>
  ({ id, number, year: 2027, status: 'emessa', payerName }) as unknown as IssuedReceipt;

const notify = (receipts: IssuedReceipt[]) =>
  generateSystemNotifications(
    [],
    [],
    [],
    [],
    [],
    [],
    new Date(2027, 4, 1),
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
    receipts,
  );

describe('avviso delle ricevute con lo stesso numero', () => {
  it('due ricevute 12/2027: un avviso con i due intestatari', () => {
    const n = notify([rc('1', '12/2027', 'Paola Rossi'), rc('2', '12/2027', 'Mario Bianchi'), rc('3', '13/2027', 'X')]);
    const dup = n.filter((x) => x.id.startsWith('notif-receipt-dup-'));
    assert.equal(dup.length, 1);
    assert.equal(dup[0].category, 'duplicati');
    assert.equal(dup[0].title, 'Due ricevute con lo stesso numero: 12/2027');
    assert.match(dup[0].description, /Paola Rossi.*Mario Bianchi/);
  });

  it('nessun numero doppio: nessun avviso', () => {
    assert.equal(
      notify([rc('1', '12/2027', 'A'), rc('2', '13/2027', 'B')]).filter((x) => x.id.startsWith('notif-receipt-dup-'))
        .length,
      0,
    );
  });
});
