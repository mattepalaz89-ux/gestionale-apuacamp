import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { backupFileName } from './backupFileName';

describe('backupFileName', () => {
  it("nome dell'associazione ripulito, anno e data", () => {
    assert.equal(backupFileName('ASD Verde!', 2027, 'backup', '2027-05-15'), 'Backup_ASD_Verde_2027_2027-05-15.json');
  });
  it('nome vuoto: ASD', () => {
    assert.equal(backupFileName('  ', 2027, 'backup', '2027-05-15'), 'Backup_ASD_2027_2027-05-15.json');
  });
  it('copia di emergenza', () => {
    assert.equal(
      backupFileName('Polisportiva', 2026, 'emergency', '2026-12-17'),
      'Backup_Emergenza_Polisportiva_2026_2026-12-17.json',
    );
  });
});
