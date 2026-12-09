import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import * as duplicatesModule from './duplicates';
import { detectDuplicatesForNewTransactions } from './duplicates';
import { generateSystemNotifications } from './notifications';
import { CashTransaction } from '../types';

// FIX 9 — Controllo duplicati: automatico, solo sui movimenti nuovi/importati,
// confronto solo con i movimenti entro ±10 giorni dalla data di ciascun movimento nuovo.

function tx(id: string, date: string, description: string, income = 50): CashTransaction {
  return {
    id,
    date,
    category: 'Evento',
    income,
    expense: null,
    method: 'Bonifico',
    description,
  };
}

function isoPlusDays(baseIso: string, days: number): string {
  const [y, m, d] = baseIso.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return dt.toISOString().slice(0, 10);
}

describe('FIX 9 - finestra di 10 giorni', () => {
  it('la finestra predefinita è di 10 giorni', () => {
    assert.equal((duplicatesModule as Record<string, unknown>).DUPLICATE_WINDOW_DAYS, 10);
  });

  it('segnala un movimento nuovo uguale a uno di 9 giorni prima', () => {
    const ledger = [
      tx('old', '2027-03-01', 'Caparra Rifugio Mario Rossi'),
      tx('new', '2027-03-10', 'Quota Rifugio Rossi Mario'),
    ];
    const groups = detectDuplicatesForNewTransactions(['new'], ledger);
    assert.equal(groups.length, 1);
    assert.deepEqual(groups[0].allTransactions.map((t) => t.id).sort(), ['new', 'old']);
  });

  it('segnala un movimento nuovo uguale a uno di 10 giorni dopo (finestra ±)', () => {
    const ledger = [
      tx('new', '2027-03-01', 'Caparra Rifugio Mario Rossi'),
      tx('old-later', '2027-03-11', 'Quota Rifugio Rossi Mario'),
    ];
    const groups = detectDuplicatesForNewTransactions(['new'], ledger);
    assert.equal(groups.length, 1);
  });

  it('non segnala un movimento uguale a 11 giorni di distanza', () => {
    const ledger = [
      tx('old', '2027-03-01', 'Caparra Rifugio Mario Rossi'),
      tx('new', '2027-03-12', 'Quota Rifugio Rossi Mario'),
    ];
    assert.equal(detectDuplicatesForNewTransactions(['new'], ledger).length, 0);
  });
});

describe('FIX 9 - confronto solo tra movimento nuovo e movimenti vicini', () => {
  it('trova il doppione del movimento nuovo anche se quel movimento vecchio ha già un altro gemello più indietro', () => {
    // B (1 marzo) e A (9 marzo) sono vecchi e simili tra loro.
    // N (17 marzo) è nuovo: è a 8 giorni da A (doppione) e a 16 da B (fuori finestra).
    const ledger = [
      tx('B', '2027-03-01', 'Caparra Rifugio Mario Rossi'),
      tx('A', '2027-03-09', 'Quota Rifugio Rossi Mario'),
      tx('N', '2027-03-17', 'Saldo Rifugio Mario Rossi'),
    ];
    const groups = detectDuplicatesForNewTransactions(['N'], ledger);
    assert.equal(groups.length, 1);
    const ids = groups[0].allTransactions.map((t) => t.id).sort();
    assert.deepEqual(ids, ['A', 'N']);
  });

  it('non riporta coppie vecchie che non riguardano i movimenti nuovi', () => {
    const ledger = [
      tx('old-1', '2027-02-01', 'Quota Tessera Mario Rossi', 20),
      tx('old-2', '2027-02-03', 'Tessera Annuale Rossi Mario', 20),
      tx('new', '2027-02-02', 'Caparra Evento Giulia Neri', 20),
    ];
    assert.equal(detectDuplicatesForNewTransactions(['new'], ledger).length, 0);
  });

  it('due movimenti importati insieme e uguali tra loro finiscono nello stesso gruppo', () => {
    const ledger = [
      tx('imp-1', '2027-04-02', 'Caparra Evento Elena Verdi', 70),
      tx('imp-2', '2027-04-02', 'Caparra Evento Verdi Elena', 70),
      tx('other', '2027-04-03', 'Caparra Evento Luca Bianchi', 70),
    ];
    const groups = detectDuplicatesForNewTransactions(['imp-1', 'imp-2'], ledger);
    assert.equal(groups.length, 1);
    assert.deepEqual(groups[0].allTransactions.map((t) => t.id).sort(), ['imp-1', 'imp-2']);
  });

  it('il gruppo indica come originale il movimento più vecchio e come doppioni gli altri', () => {
    const ledger = [
      tx('new', '2027-05-12', 'Caparra Rifugio Verdi Elena', 70),
      tx('old', '2027-05-10', 'Caparra Evento Elena Verdi', 70),
    ];
    const [grp] = detectDuplicatesForNewTransactions(['new'], ledger);
    assert.equal(grp.originalTransaction.id, 'old');
    assert.deepEqual(grp.duplicateTransactions.map((t) => t.id), ['new']);
    assert.equal(grp.daysSpan, 2);
    assert.equal(grp.amount, 70);
    assert.equal(grp.direction, 'income');
    assert.ok(grp.signature.startsWith('dup:'));
  });

  it('rispetta i gruppi segnati come "non è un duplicato" e le modalità stesso giorno / spento', () => {
    const ledger = [
      tx('old', '2027-05-10', 'Caparra Evento Elena Verdi', 70),
      tx('new', '2027-05-12', 'Caparra Rifugio Verdi Elena', 70),
    ];
    const [grp] = detectDuplicatesForNewTransactions(['new'], ledger);
    assert.equal(
      detectDuplicatesForNewTransactions(['new'], ledger, [], [], undefined, [grp.signature]).length,
      0
    );
    assert.equal(
      detectDuplicatesForNewTransactions(['new'], ledger, [], [], undefined, [], 'same_day').length,
      0
    );
    assert.equal(
      detectDuplicatesForNewTransactions(['new'], ledger, [], [], undefined, [], 'off').length,
      0
    );
  });

  it('movimenti senza data leggibile: doppioni solo se il testo della data è identico', () => {
    const ledger = [
      tx('old', 'n.d.', 'Caparra Evento Elena Verdi', 70),
      tx('new', 'n.d.', 'Caparra Rifugio Verdi Elena', 70),
      tx('other', 'boh', 'Caparra Rifugio Verdi Elena', 70),
    ];
    const groups = detectDuplicatesForNewTransactions(['new'], ledger);
    assert.equal(groups.length, 1);
    assert.deepEqual(groups[0].allTransactions.map((t) => t.id).sort(), ['new', 'old']);
  });

  it(
    'con 10.000 movimenti in archivio controlla 300 movimenti importati in meno di un secondo e mezzo',
    { timeout: 5000 },
    () => {
      const ledger: CashTransaction[] = [];
      const names = ['Rossi', 'Bianchi', 'Verdi', 'Neri', 'Gialli', 'Russo', 'Ferrari', 'Esposito'];
      const firsts = ['Mario', 'Luca', 'Anna', 'Elena', 'Paolo', 'Sara', 'Giulia', 'Marco'];
      for (let i = 0; i < 10000; i++) {
        const person = `${firsts[i % 8]} ${names[Math.floor(i / 8) % 8]}${Math.floor(i / 64)}`;
        ledger.push(tx(`old-${i}`, isoPlusDays('2027-01-01', i % 360), `Quota ${person}`, 30));
      }
      const newIds: string[] = [];
      for (let i = 0; i < 300; i++) {
        const id = `imp-${i}`;
        newIds.push(id);
        ledger.push(tx(id, isoPlusDays('2027-01-01', i % 360), `Quota Nuovo${i} Socio${i}`, 30));
      }
      const start = Date.now();
      const groups = detectDuplicatesForNewTransactions(newIds, ledger);
      const elapsed = Date.now() - start;
      assert.equal(groups.length, 0);
      assert.ok(elapsed < 1500, `controllo troppo lento: ${elapsed} ms`);
    }
  );
});

describe('FIX 9 - notifiche e comandi manuali', () => {
  it('le notifiche mostrano i gruppi già trovati dal controllo, senza riscandire il registro', () => {
    const ledger = [
      tx('old', '2027-05-10', 'Caparra Evento Elena Verdi', 70),
      tx('new', '2027-05-12', 'Caparra Rifugio Verdi Elena', 70),
    ];
    const groups = detectDuplicatesForNewTransactions(['new'], ledger);
    const notifs = generateSystemNotifications(
      [],
      [],
      [],
      [],
      [],
      [],
      new Date('2027-05-13'),
      [],
      [],
      [],
      undefined,
      [],
      [],
      'strict',
      [],
      undefined,
      undefined,
      groups
    );
    const dup = notifs.filter((n) => n.category === 'duplicati');
    assert.equal(dup.length, 1);
    assert.equal(dup[0].targetType, 'duplicate_group');

    const ignored = generateSystemNotifications(
      [],
      [],
      [],
      [],
      [],
      [],
      new Date('2027-05-13'),
      [],
      [],
      [groups[0].signature],
      undefined,
      [],
      [],
      'strict',
      [],
      undefined,
      undefined,
      groups
    );
    assert.equal(ignored.filter((n) => n.category === 'duplicati').length, 0);
  });

  it('le notifiche non cercano doppioni da sole nel registro completo', () => {
    const ledger = [
      tx('old-1', '2027-05-10', 'Caparra Evento Elena Verdi', 70),
      tx('old-2', '2027-05-12', 'Caparra Rifugio Verdi Elena', 70),
    ];
    const notifs = generateSystemNotifications(
      [],
      [],
      [],
      [],
      [],
      [],
      new Date('2027-05-13'),
      [],
      ledger
    );
    assert.equal(notifs.filter((n) => n.category === 'duplicati').length, 0);
  });

  it('non esiste più il generatore di movimenti finti per simulare i duplicati', () => {
    assert.equal(
      (duplicatesModule as Record<string, unknown>).createSampleDuplicateTransactions,
      undefined
    );
  });
});
