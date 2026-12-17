import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { SECTIONS } from './sections';
import { fullGuideSections } from './fullGuide';

describe('fullGuideSections', () => {
  it('senza ricerca: tutte le pagine, ognuna con le sue righe', () => {
    const all = fullGuideSections('', 'all');
    assert.equal(all.length, SECTIONS.length);
    assert.ok(all.every((s) => s.items.length > 0));
  });
  it('una pagina sola', () => {
    assert.deepEqual(
      fullGuideSections('', 'cassa').map((s) => s.id),
      ['cassa'],
    );
  });
  it('ricerca senza maiuscole né accenti, nel titolo o nelle righe', () => {
    const ids = fullGuideSections('RICEVUT', 'all').map((s) => s.id);
    assert.ok(ids.includes('ricevute'));
    assert.ok(fullGuideSections('TESSÈRE', 'all').some((s) => s.id === 'tessere'));
  });
  it('la pagina trovata dal titolo mostra tutte le sue righe; trovata da una riga mostra solo quelle', () => {
    const byTitle = fullGuideSections('scadenze', 'all').find((s) => s.id === 'scadenze');
    assert.equal(byTitle?.items.length, 5);
    const byRow = fullGuideSections('punto di ripristino', 'all').find((s) => s.id === 'drive-backup');
    assert.equal(byRow?.items.length, 1);
  });
  it('nessun risultato: elenco vuoto', () => {
    assert.deepEqual(fullGuideSections('zzzqqq', 'all'), []);
  });
});
