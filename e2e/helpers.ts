import { expect, type Page } from '@playwright/test';

// Valori del finto Drive (vedi e2e/fake/fakeGoogle.ts).
export const SEED_MEMBERS = 250;
export const USER_EMAIL = 'segreteria@example.org';

// --- Lettura dello stato -----------------------------------------------------

export type DriveLogEntry = { op: string; members?: number; expectedVersion?: string | null };

export const driveLog = (p: Page): Promise<DriveLogEntry[]> =>
  p.evaluate(() => (window as any).__drive.log.map(({ t: _t, ...rest }: any) => rest));

export const driveOps = async (p: Page): Promise<string[]> =>
  (await driveLog(p)).map((l) => l.op + (l.members !== undefined ? ':' + l.members : ''));

export const saves = async (p: Page) => (await driveLog(p)).filter((l) => l.op === 'SAVE');

export const driveMembers = (p: Page): Promise<number> =>
  p.evaluate(() => JSON.parse((window as any).__drive.content).members.length);

export const driveProfileName = (p: Page): Promise<string> =>
  p.evaluate(() => JSON.parse((window as any).__drive.content).profile.name);

/** Numero di soci mostrato nella barra laterale (voce "Soci N"). */
export const membersShownInApp = async (p: Page): Promise<number | null> => {
  const button = p.getByRole('button', { name: /^Soci \d+$/ }).first();
  if (!(await button.isVisible().catch(() => false))) return null;
  const m = ((await button.textContent()) || '').match(/(\d+)\s*$/);
  return m ? Number(m[1]) : null;
};

/** Aspetta la fine dell'avvio dell'app (controllo sessione Google + lettura copia locale). */
async function waitStartup(p: Page) {
  await expect.poll(() => p.evaluate(() => !!(window as any).__authResolved)).toBe(true);
  await expect(loginButton(p)).toBeVisible();
  await p.waitForTimeout(300); // lettura asincrona della copia locale dopo il controllo sessione
}

/**
 * Invariante principale: il database su Drive ha ancora tutti i soci
 * e nessun salvataggio ha mai scritto meno soci di quelli presenti.
 */
export async function expectDriveIntact(p: Page) {
  expect(await driveMembers(p), 'soci nel database su Drive').toBe(SEED_MEMBERS);
  const shrinking = (await saves(p)).filter((s) => (s.members ?? 0) < SEED_MEMBERS);
  expect(shrinking, 'salvataggi che hanno ridotto i soci su Drive: ' + JSON.stringify(await driveOps(p))).toEqual([]);
}

// --- Azioni ------------------------------------------------------------------

/** Modifica il database sul finto Drive prima dell'accesso (la funzione gira nel browser). */
export async function setDriveDb(p: Page, patch: (db: any) => void) {
  await p.evaluate((fnSrc) => {
    const w = window as any;
    const db = JSON.parse(w.__drive.content);
    // eslint-disable-next-line no-new-func
    new Function('db', fnSrc)(db);
    w.__drive.content = JSON.stringify(db);
  }, `(${patch.toString()})(db)`);
}

export async function openApp(p: Page, query = '') {
  await p.goto('/' + (query ? '?' + query : ''));
  await waitStartup(p);
}

export const loginButton = (p: Page) => p.getByRole('button', { name: /Connetti Google/i }).first();

export async function login(p: Page) {
  await loginButton(p).click();
}

export async function waitDriveLoaded(p: Page) {
  await expect(p.locator('#drive-loading-overlay')).toBeHidden({ timeout: 15_000 });
  await expect.poll(() => membersShownInApp(p)).toBe(SEED_MEMBERS);
}

/** Cambia il nome dell'associazione dalla procedura guidata di "Dati associazione" (una modifica reale ai dati). */
export async function editAssociationName(p: Page, name: string) {
  await p.getByRole('button', { name: /^Dati associazione$/ }).first().click({ timeout: 3000 });
  await p.getByRole('button', { name: /configurazione guidata/i }).first().click({ timeout: 3000 });
  await fillWizardName(p, name);
}

/** Compila il primo campo della procedura guidata e la porta fino al salvataggio. */
export async function fillWizardName(p: Page, name: string) {
  const dialog = p.locator('div.fixed.inset-0');
  await p.locator('.fixed input[type=text], .fixed input:not([type])').first().fill(name);
  for (let i = 0; i < 8; i++) {
    const done = dialog.getByRole('button', { name: /Salva|Completa|Fine|Conferma/i }).last();
    if (await done.isVisible().catch(() => false)) {
      await done.click();
      return;
    }
    await dialog.getByRole('button', { name: /Avanti/ }).last().click();
    await p.waitForTimeout(200);
  }
  throw new Error('Procedura guidata: pulsante di salvataggio non trovato');
}

/**
 * Scrive nella memoria del browser (IndexedDB) una copia locale vecchia,
 * come quella rimasta su un secondo dispositivo. Ricarica la pagina dopo.
 */
export async function seedLocalCopy(
  p: Page,
  key: string,
  copy: { members: number; version: number; updatedAt: string; updatedBy: string; lastSynced?: number },
) {
  // Aspetta che l'app abbia creato il proprio database locale, per non crearlo noi senza tabelle.
  await expect
    .poll(() => p.evaluate(async () => (await indexedDB.databases()).some((d) => d.name === 'gestionale_asd_local')))
    .toBe(true);
  await p.evaluate(async ({ key, copy }) => {
    const base = JSON.parse((window as any).__drive.content);
    const state = {
      ...base,
      members: base.members.slice(0, copy.members),
      version: copy.version,
      updatedAt: copy.updatedAt,
      updatedBy: copy.updatedBy,
    };
    await new Promise<void>((resolve, reject) => {
      const req = indexedDB.open('gestionale_asd_local');
      req.onerror = () => reject(req.error);
      req.onsuccess = () => {
        const tx = req.result.transaction('snapshots', 'readwrite');
        tx.objectStore('snapshots').put({
          key,
          email: key.split(':')[1],
          state,
          lastSyncedVersion: copy.lastSynced ?? null,
          savedAt: new Date().toISOString(),
        });
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      };
    });
  }, { key, copy });
  await p.reload();
  await waitStartup(p);
  if (key === 'snapshot:local') {
    // senza accesso Google l'app mostra la copia locale
    await expect.poll(() => membersShownInApp(p)).toBe(copy.members);
  }
}

export const conflictUseDriveButton = (p: Page) => p.getByRole('button', { name: 'Usa Versione Google Drive' });

// --- Ricevute ----------------------------------------------------------------

export const driveReceipts = (p: Page): Promise<any[]> =>
  p.evaluate(() => JSON.parse((window as any).__drive.content).receipts || []);

export const driveUploads = (p: Page): Promise<{ id: string; name: string; existing: boolean }[]> =>
  p.evaluate(() => (window as any).__drive.uploads || []);

/** Apre la ricevuta del primo socio dall'anagrafica. */
export async function openFirstMemberReceipt(p: Page) {
  await p.getByRole('button', { name: /^Soci \d+$/ }).click();
  await p.getByRole('button', { name: /^Altre azioni per / }).first().click();
  await p.getByRole('menuitem', { name: 'Emetti ricevuta' }).click();
  await expect(receiptDownloadButton(p)).toBeVisible();
}

export const receiptDownloadButton = (p: Page) => p.getByRole('button', { name: /Scarica PDF con Overlay/ });
