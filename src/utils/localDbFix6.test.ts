import test from 'node:test';
import assert from 'node:assert/strict';
import * as localDb from './localDb';
import { createDefaultAppState } from './storage';

test('FIX 6: se il browser non salva i dati in locale, l\'app viene avvisata', async () => {
  const subscribe = (localDb as any).subscribeLocalDbWriteStatus;
  assert.equal(typeof subscribe, 'function', 'serve un modo per sapere se il salvataggio locale fallisce');
  const events: boolean[] = [];
  const unsubscribe = subscribe((ok: boolean) => events.push(ok));
  try {
    // In Node non esiste IndexedDB: i dati restano solo in memoria e vanno persi alla chiusura
    await localDb.saveLocalSnapshot('avviso@example.org', createDefaultAppState(2027), 1);
    assert.deepEqual(events.slice(-1), [false]);
  } finally {
    unsubscribe();
  }
});
