import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { it as messages } from './it';
import { t, tPlural, formatCurrency, formatDate } from './index';

// Redesign tappa 1a — I testi dell'interfaccia stanno in un solo file (it.ts);
// importi e date si formattano con Intl it-IT.

const norm = (s: string) => s.replace(/\s/g, ' ');

describe('testi', () => {
  it('t restituisce il testo della chiave', () => {
    assert.equal(t('common.actions.save'), 'Salva');
  });

  it('una chiave inesistente restituisce la chiave stessa', () => {
    assert.equal(t('chiave.inesistente' as never), 'chiave.inesistente');
  });

  it('tPlural sceglie la forma giusta e sostituisce {count}', () => {
    assert.equal(tPlural('common.items', 3), '3 elementi');
    assert.equal(tPlural('common.items', 1), '1 elemento');
    assert.equal(tPlural('common.items', 0), '0 elementi');
  });

  it('nessun testo è vuoto o contiene il nome di un ente', () => {
    const walk = (node: unknown, where: string) => {
      if (typeof node === 'string') {
        assert.ok(node.trim().length > 0, `${where} è vuoto`);
        assert.doesNotMatch(node, /US ACLI/, `${where} cita un ente`);
        return;
      }
      for (const [k, v] of Object.entries(node as Record<string, unknown>)) walk(v, where ? `${where}.${k}` : k);
    };
    walk(messages, '');
  });
});

describe('formattazione', () => {
  it('formatCurrency usa euro, virgola decimale e punti delle migliaia come Intl it-IT', () => {
    assert.equal(norm(formatCurrency(1500.5)), '1500,50 €');
    assert.equal(norm(formatCurrency(12345.6)), '12.345,60 €');
    assert.equal(norm(formatCurrency(-12.5)), '-12,50 €');
    assert.equal(norm(formatCurrency(0)), '0,00 €');
  });

  it('formatDate: breve, lunga, non valida', () => {
    assert.equal(formatDate('2027-03-05'), '05/03/2027');
    assert.equal(formatDate('2027-03-05', 'long'), '5 marzo 2027');
    assert.equal(formatDate('boh'), '');
    assert.equal(formatDate(''), '');
  });

  it('formatDate non sposta il giorno per il fuso orario', () => {
    assert.equal(formatDate('2027-01-01'), '01/01/2027');
    assert.equal(formatDate('2027-12-31'), '31/12/2027');
  });
});
