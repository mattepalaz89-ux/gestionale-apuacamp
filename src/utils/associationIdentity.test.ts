import test from 'node:test';
import assert from 'node:assert/strict';
import { createDefaultAppState, migrateState } from './storage';
import { deriveAssociationId, isPlaceholderAssociationId } from './migrations';
import {
  loadLiveDatabaseFromDrive,
  readAssociationIdFromDbContent,
} from '../services/googleWorkspace';

// ---------------------------------------------------------------------------
// Identificativo dell'associazione (FIX 5)
// ---------------------------------------------------------------------------

test('FIX 5: due associazioni nuove ricevono identificativi diversi e mai segnaposto', () => {
  const a = createDefaultAppState(2027).profile.associationId;
  const b = createDefaultAppState(2027).profile.associationId;
  assert.ok(a && b);
  assert.notEqual(a, b);
  assert.equal(isPlaceholderAssociationId(a), false);
  assert.match(a!, /^asd-/);
});

test('FIX 5: un identificativo già salvato non cambia mai (es. Apuacamp)', () => {
  const migrated = migrateState({ profile: { name: 'ASD Apuacamp', associationId: 'asd-92040180455' } }, 2027);
  assert.equal(migrated.profile.associationId, 'asd-92040180455');
  assert.equal(deriveAssociationId(migrated.profile), 'asd-92040180455');
});

test('FIX 5: il segnaposto "la-tua-a-s-d" viene sostituito; con codice fiscale l\'ID è stabile', () => {
  const noCf = migrateState({ profile: { name: 'La Tua A.S.D.', associationId: 'la-tua-a-s-d' } }, 2027);
  assert.equal(isPlaceholderAssociationId(noCf.profile.associationId), false);
  // una volta assegnato resta quello
  assert.equal(migrateState(noCf, 2027).profile.associationId, noCf.profile.associationId);

  const withCf = migrateState({ profile: { name: 'La Tua A.S.D.', associationId: 'la-tua-a-s-d', fiscalCode: '9123 4567 890' } }, 2027);
  assert.equal(withCf.profile.associationId, 'asd-91234567890');
});

test('FIX 5: dati vecchi senza ID e senza codice fiscale non ricevono più un ID ricavato dal nome', () => {
  const x = migrateState({ profile: { name: 'Polisportiva Esempio' } }, 2027).profile.associationId;
  const y = migrateState({ profile: { name: 'Polisportiva Esempio' } }, 2027).profile.associationId;
  assert.notEqual(x, 'polisportiva-esempio');
  assert.notEqual(x, y);
});

test('FIX 5: readAssociationIdFromDbContent legge l\'ID scritto nel file', () => {
  assert.equal(readAssociationIdFromDbContent('{"profile":{"associationId":"asd-xyz"}}'), 'asd-xyz');
  assert.equal(readAssociationIdFromDbContent('{"profile":{}}'), undefined);
  assert.equal(readAssociationIdFromDbContent('non json'), undefined);
});

// ---------------------------------------------------------------------------
// Ricerca del database su Drive (FIX 5): mai ripiegare sui vecchi backup
// ---------------------------------------------------------------------------

type FakeFile = { id: string; name: string; appProperties?: Record<string, string>; content?: string; parents?: string[]; mimeType?: string };

function installFakeDrive(files: FakeFile[]) {
  const calls: { method: string; url: string; body?: string }[] = [];
  const g = globalThis as any;
  const store = new Map<string, string>([
    ['apuacamp_google_oauth_token', 'fake-token'],
    ['apuacamp_google_oauth_expiry', String(Date.now() + 3_600_000)],
  ]);
  g.window = {
    sessionStorage: {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
      removeItem: (k: string) => void store.delete(k),
    },
  };
  const originalFetch = g.fetch;
  g.fetch = async (input: string, init?: any) => {
    const url = String(input);
    const method = init?.method || 'GET';
    calls.push({ method, url, body: typeof init?.body === 'string' ? init.body : undefined });
    const json = (data: unknown) => new Response(JSON.stringify(data), { status: 200, headers: { 'Content-Type': 'application/json' } });

    if (url.includes('/drive/v3/files?q=')) {
      const q = decodeURIComponent(url.split('q=')[1].split('&')[0]);
      let result = [...files];
      if (q.includes("appProperties has { key='gestionaleAsdDb'")) result = result.filter((f) => f.appProperties?.gestionaleAsdDb === '1');
      else if (q.includes("mimeType = 'application/vnd.google-apps.folder'")) {
        const name = q.match(/name = '([^']+)'/)?.[1];
        const parent = q.match(/'([^']+)' in parents/)?.[1];
        result = result.filter((f) => f.mimeType === 'application/vnd.google-apps.folder' && f.name === name && (!parent || f.parents?.includes(parent)));
      } else if (q.includes('in parents') && q.includes('name =')) {
        const name = q.match(/name = '([^']+)'/)?.[1];
        const parents = [...q.matchAll(/'([^']+)' in parents/g)].map((m) => m[1]);
        result = result.filter((f) => f.name === name && f.parents?.some((p) => parents.includes(p)));
      } else if (q.includes('name =')) {
        const name = q.match(/name = '([^']+)'/)?.[1];
        result = result.filter((f) => f.name === name);
      } else if (q.includes('name contains')) {
        result = result.filter((f) => /Backup_Apuacamp|Database_ASD/.test(f.name));
      }
      return json({ files: result.map(({ content: _c, ...meta }) => ({ ...meta, version: '7' })) });
    }
    const idMatch = url.match(/\/drive\/v3\/files\/([^?/]+)/);
    if (idMatch && url.includes('alt=media')) {
      const f = files.find((x) => x.id === decodeURIComponent(idMatch[1]));
      return f?.content ? new Response(f.content, { status: 200 }) : new Response('', { status: 404 });
    }
    if (idMatch && method === 'PATCH') {
      return json({ id: idMatch[1], version: '8', modifiedTime: new Date().toISOString() });
    }
    if (idMatch) return json({ id: idMatch[1], version: '7', trashed: false });
    return new Response('{}', { status: 404 });
  };
  return {
    calls,
    restore: () => {
      g.fetch = originalFetch;
      delete g.window;
    },
  };
}

test('FIX 5: senza database su Drive NON viene usato un vecchio backup (Backup_Apuacamp / Database_ASD)', async () => {
  const fake = installFakeDrive([
    { id: 'old-backup', name: 'Backup_Apuacamp_2025-06-01.json', content: '{"members":[{"id":"vecchio"}]}' },
    { id: 'old-db', name: 'Database_ASD_vecchio.json', content: '{"members":[]}' },
  ]);
  try {
    const result = await loadLiveDatabaseFromDrive({ associationId: 'asd-locale' });
    assert.equal(result, null);
    assert.equal(fake.calls.some((c) => c.url.includes('alt=media')), false, 'nessun file deve essere scaricato');
    assert.equal(fake.calls.some((c) => decodeURIComponent(c.url).includes('name contains')), false);
  } finally {
    fake.restore();
  }
});

test('FIX 5: un database omonimo fuori dalla cartella "Gestionale ASD" non viene preso', async () => {
  const fake = installFakeDrive([
    { id: 'stray', name: 'database_gestionale_asd.json', parents: ['altra-cartella'], content: '{"profile":{"associationId":"asd-altra"},"members":[]}' },
  ]);
  try {
    assert.equal(await loadLiveDatabaseFromDrive({ associationId: 'asd-locale' }), null);
  } finally {
    fake.restore();
  }
});

test('FIX 5: il database legacy in "Gestionale ASD/07_Backup_Sistema" viene etichettato con l\'ID scritto nel file', async () => {
  const fake = installFakeDrive([
    { id: 'root', name: 'Gestionale ASD', mimeType: 'application/vnd.google-apps.folder' },
    { id: 'f07', name: '07_Backup_Sistema', mimeType: 'application/vnd.google-apps.folder', parents: ['root'] },
    { id: 'legacy', name: 'database_gestionale_asd.json', parents: ['f07'], content: '{"profile":{"associationId":"asd-del-file"},"members":[]}' },
  ]);
  try {
    const result = await loadLiveDatabaseFromDrive({ associationId: 'asd-copia-locale' });
    assert.equal(result?.fileId, 'legacy');
    const patch = fake.calls.find((c) => c.method === 'PATCH');
    assert.ok(patch?.body, 'il file legacy deve essere etichettato');
    const props = JSON.parse(patch!.body!).appProperties;
    assert.equal(props.gestionaleAsdDb, '1');
    assert.equal(props.associationId, 'asd-del-file');
  } finally {
    fake.restore();
  }
});
