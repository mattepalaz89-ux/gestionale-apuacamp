import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { DriveBackupEntry } from '../types';
import { DRIVE_FOLDER_KEYS, backupFileName, formatDateTimeIt, restorePointRows } from './drivePage';

// Pacchetto D-5 — Impostazioni › Drive e backup (redesign 2b-13b, IMP-01…03, IMP-14).

const at = (y: number, m: number, d: number, h: number, min: number) => new Date(y, m - 1, d, h, min).toISOString();

describe('formatDateTimeIt', () => {
  it('scrive giorno/mese/anno e l’ora con i minuti', () => {
    assert.equal(formatDateTimeIt(at(2027, 5, 15, 14, 5)), '15/05/2027 alle 14:05');
  });
  it('una data non valida o mancante non mostra nulla', () => {
    assert.equal(formatDateTimeIt(undefined), '');
    assert.equal(formatDateTimeIt('ieri'), '');
  });
});

describe('restorePointRows', () => {
  const entry = (id: string, when: string, over: Partial<DriveBackupEntry> = {}): DriveBackupEntry => ({
    id,
    name: 'backup_' + id,
    modifiedTime: when,
    ...over,
  });

  it('mette prima i più recenti e ne mostra al massimo 20', () => {
    const list = Array.from({ length: 25 }, (_, i) => entry('b' + i, at(2027, 1, i + 1, 9, 0)));
    const rows = restorePointRows(list);
    assert.equal(rows.length, 20);
    assert.equal(rows[0].id, 'b24');
    assert.equal(rows[19].id, 'b5');
  });

  it('traduce il motivo in un testo e un tono; senza motivo è un punto manuale', () => {
    const rows = restorePointRows([
      entry('a', at(2027, 1, 3, 9, 0), { reason: 'pre-archive', version: 7 }),
      entry('b', at(2027, 1, 2, 9, 0), { reason: 'daily' }),
      entry('c', at(2027, 1, 1, 9, 0)),
    ]);
    assert.deepEqual(
      rows.map((r) => [r.reasonKey, r.tone]),
      [
        ['settings.drive.reason.pre-archive', 'warning'],
        ['settings.drive.reason.daily', 'info'],
        ['settings.drive.reason.manual', 'success'],
      ],
    );
    assert.equal(rows[0].version, 7);
    assert.equal(rows[0].when, '03/01/2027 alle 09:00');
  });

  it('un motivo sconosciuto conta come punto manuale', () => {
    const rows = restorePointRows([entry('x', at(2027, 1, 1, 9, 0), { reason: 'boh' as never })]);
    assert.equal(rows[0].reasonKey, 'settings.drive.reason.manual');
  });
});

describe('backupFileName', () => {
  it('usa lo stesso nome di prima: Backup_<associazione>_<anno>_<data>.json', () => {
    assert.equal(backupFileName('ASD Le Mele!', 2027, '2027-05-15'), 'Backup_ASD_Le_Mele_2027_2027-05-15.json');
    assert.equal(backupFileName('  ', 2027, '2027-05-15'), 'Backup_ASD_2027_2027-05-15.json');
  });
});

describe('DRIVE_FOLDER_KEYS', () => {
  it('elenca le 7 cartelle del Drive nell’ordine dei numeri', () => {
    assert.equal(DRIVE_FOLDER_KEYS.length, 7);
    assert.equal(DRIVE_FOLDER_KEYS[0], 'anagrafica_soci');
    assert.equal(DRIVE_FOLDER_KEYS[6], 'backup_sistema');
  });
});
