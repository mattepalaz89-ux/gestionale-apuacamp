// Patch S-1 (dicembre 2026): due persone lavorano insieme sullo stesso account da due dispositivi.
// "L'altro dispositivo" è simulato scrivendo direttamente nel finto Drive (window.__drive)
// e aumentandone la versione, come farebbe un salvataggio vero.
//
// SE UN TEST FALLISCE: le modifiche di una delle due persone possono andare perse,
// oppure torna la richiesta continua di scegliere tra le due versioni. Non disattivare il test.
import { expect, test, type Page } from '@playwright/test';
import {
  SEED_MEMBERS,
  USER_EMAIL,
  conflictUseDriveButton,
  driveMembers,
  driveOps,
  driveProfileName,
  editAssociationName,
  login,
  membersShownInApp,
  openApp,
  saves,
  setDriveDb,
  waitDriveLoaded,
} from './helpers';

/** L'altro dispositivo salva su Drive: modifica il database e ne aumenta la versione. */
async function otherDeviceSaves(p: Page, patch: (db: any) => void) {
  await setDriveDb(p, patch);
  await p.evaluate(() => {
    const w = window as any;
    const db = JSON.parse(w.__drive.content);
    db.version = (db.version || 1) + 1;
    w.__drive.content = JSON.stringify(db);
    w.__drive.version++;
  });
}

const driveDb = (p: Page): Promise<any> => p.evaluate(() => JSON.parse((window as any).__drive.content));
const notice = (p: Page) => p.getByTestId('remote-updated-notice');

async function openMembers(p: Page) {
  await p.getByRole('button', { name: /^Soci \d+$/ }).click();
}

/** Primo interruttore "Pagata / Da pagare" della lista e nome del socio a cui appartiene. */
async function firstPaidToggle(p: Page) {
  const toggle = p.getByRole('button', { name: /^(Pagata|Da pagare), / }).first();
  const label = (await toggle.getAttribute('aria-label')) || '';
  return { toggle, name: label.replace(/^(Pagata|Da pagare), /, '') };
}

/**
 * Copia locale di questo dispositivo con modifiche non ancora salvate su Drive,
 * più la "base" (l'ultima versione di Drive vista da qui), come la lascia l'app.
 */
async function seedLocalWithBase(p: Page, editLocal: (state: any) => void) {
  await expect
    .poll(() => p.evaluate(async () => (await indexedDB.databases()).some((d) => d.name === 'gestionale_asd_local')))
    .toBe(true);
  await p.evaluate(
    async ({ email, fnSrc }) => {
      const base = JSON.parse((window as any).__drive.content);
      const state = JSON.parse(JSON.stringify(base));
      // eslint-disable-next-line no-new-func
      new Function('state', fnSrc)(state);
      state.version = base.version + 1;
      state.updatedAt = new Date(Date.now() - 60_000).toISOString();
      state.updatedBy = email;
      await new Promise<void>((resolve, reject) => {
        const req = indexedDB.open('gestionale_asd_local');
        req.onerror = () => reject(req.error);
        req.onsuccess = () => {
          const tx = req.result.transaction('snapshots', 'readwrite');
          tx.objectStore('snapshots').put({
            key: 'snapshot:' + email,
            email,
            state,
            syncBase: base,
            lastSyncedVersion: base.version,
            savedAt: new Date().toISOString(),
          });
          tx.oncomplete = () => resolve();
          tx.onerror = () => reject(tx.error);
        };
      });
    },
    { email: USER_EMAIL, fnSrc: `(${editLocal.toString()})(state)` },
  );
  await p.reload();
  await expect.poll(() => p.evaluate(() => !!(window as any).__authResolved)).toBe(true);
}

test.describe('Due dispositivi sullo stesso account', () => {
  test('modifiche diverse fatte insieme: arrivano tutte su Drive, senza la richiesta di scegliere', async ({
    page,
  }) => {
    await openApp(page);
    await login(page);
    await waitDriveLoaded(page);
    await openMembers(page);
    const { toggle, name } = await firstPaidToggle(page);

    await toggle.click(); // qui: quota di un socio "da pagare"
    await otherDeviceSaves(page, (db) => {
      // là: un socio nuovo
      db.members.push({ ...db.members[0], id: 'altro-1', childName: 'Socio Aggiunto Altrove', isPaid: true });
    });

    await expect.poll(() => saves(page).then((l) => l.length), { timeout: 15_000 }).toBe(1);
    expect(await driveMembers(page)).toBe(SEED_MEMBERS + 1);
    const db = await driveDb(page);
    expect(db.members.find((m: any) => m.id === 'altro-1')?.childName).toBe('Socio Aggiunto Altrove');
    expect(db.members.find((m: any) => m.childName === name)?.isPaid, 'la modifica fatta qui').toBe(false);
    await expect(notice(page)).toContainText('Unite le modifiche fatte da un altro dispositivo');
    await expect(conflictUseDriveButton(page)).toBeHidden();
    await expect.poll(() => membersShownInApp(page)).toBe(SEED_MEMBERS + 1);
  });

  test("lo stesso dato cambiato da tutti e due: resta il più recente, l'altro va nei backup", async ({ page }) => {
    await openApp(page);
    await login(page);
    await waitDriveLoaded(page);
    await otherDeviceSaves(page, (db) => {
      db.profile.name = 'Nome scelto altrove';
      db.updatedAt = new Date(Date.now() - 5_000).toISOString();
    });
    await editAssociationName(page, 'Nome scelto qui'); // più recente

    await expect.poll(() => driveProfileName(page), { timeout: 15_000 }).toBe('Nome scelto qui');
    await expect(notice(page)).toContainText('«Dati dell’associazione» (nome) era cambiato anche lì');
    await expect(notice(page)).toContainText('backup su Drive');
    expect(await driveOps(page)).toContain('BACKUP:pre-merge:' + SEED_MEMBERS);
    await expect(conflictUseDriveButton(page)).toBeHidden();
    expect(await driveMembers(page)).toBe(SEED_MEMBERS);
  });

  test("se la modifica più recente è quella dell'altro dispositivo: resta quella, la nostra va nei backup", async ({
    page,
  }) => {
    await openApp(page);
    await login(page);
    await waitDriveLoaded(page);
    await editAssociationName(page, 'Nome scelto qui');
    await otherDeviceSaves(page, (db) => {
      db.profile.name = 'Nome scelto altrove';
      db.updatedAt = new Date(Date.now() + 60_000).toISOString(); // più recente
    });

    await expect(notice(page)).toContainText('«Dati dell’associazione» (nome) era cambiato anche lì', {
      timeout: 15_000,
    });
    expect(await driveProfileName(page)).toBe('Nome scelto altrove');
    expect(await driveOps(page)).toContain('BACKUP:pre-merge:' + SEED_MEMBERS);
    await expect(conflictUseDriveButton(page)).toBeHidden();
  });

  test('socio eliminato altrove mentre qui lo si modificava: resta, con un avviso', async ({ page }) => {
    await openApp(page);
    await login(page);
    await waitDriveLoaded(page);
    await openMembers(page);
    const { toggle, name } = await firstPaidToggle(page);

    await toggle.click();
    await page.evaluate((childName) => {
      const w = window as any;
      const db = JSON.parse(w.__drive.content);
      db.members = db.members.filter((m: any) => m.childName !== childName);
      db.version += 1;
      w.__drive.content = JSON.stringify(db);
      w.__drive.version++;
    }, name);

    await expect(notice(page)).toContainText(
      `«${name}» era stato eliminato da un altro dispositivo ma era stato modificato qui: l’ho tenuto.`,
      { timeout: 15_000 },
    );
    await expect.poll(() => driveMembers(page), { timeout: 15_000 }).toBe(SEED_MEMBERS);
    const db = await driveDb(page);
    expect(db.members.find((m: any) => m.childName === name)?.isPaid).toBe(false);
    await expect(conflictUseDriveButton(page)).toBeHidden();
  });

  test("i dati salvati dall'altro dispositivo compaiono qui entro 15 secondi", async ({ page }) => {
    await openApp(page);
    await login(page);
    await waitDriveLoaded(page);
    await otherDeviceSaves(page, (db) => {
      db.members.push({ ...db.members[0], id: 'altro-2', childName: 'Socio Arrivato Da Solo' });
    });
    await expect.poll(() => membersShownInApp(page), { timeout: 17_000, intervals: [500] }).toBe(SEED_MEMBERS + 1);
    await expect(conflictUseDriveButton(page)).toBeHidden();
    expect(await saves(page), "nessuna scrittura: c'era solo da leggere").toEqual([]);
  });
});

test.describe("All'accesso, con modifiche di questo dispositivo non ancora su Drive", () => {
  test('Drive cambiato nel frattempo: le due versioni vengono unite senza chiedere', async ({ page }) => {
    await openApp(page);
    await seedLocalWithBase(page, (state) => {
      state.members[5].parentPhone = '3330000005'; // modifica fatta qui, mai arrivata su Drive
    });
    await otherDeviceSaves(page, (db) => {
      db.profile.name = 'Cambiato altrove';
    });
    await login(page);
    await waitDriveLoaded(page);

    await expect.poll(async () => (await driveDb(page)).members[5].parentPhone, { timeout: 15_000 }).toBe('3330000005');
    expect(await driveProfileName(page)).toBe('Cambiato altrove');
    expect(await driveMembers(page)).toBe(SEED_MEMBERS);
    await expect(conflictUseDriveButton(page)).toBeHidden();
  });

  test("l'unione eliminerebbe più di 10 soci da Drive: si chiede alla persona", async ({ page }) => {
    await openApp(page);
    await seedLocalWithBase(page, (state) => {
      state.members = state.members.slice(11); // qui risultano eliminati 11 soci
    });
    await otherDeviceSaves(page, (db) => {
      db.profile.name = 'Cambiato altrove';
    });
    await login(page);

    await expect(conflictUseDriveButton(page)).toBeVisible({ timeout: 15_000 });
    expect(await driveMembers(page)).toBe(SEED_MEMBERS);
    expect(await saves(page)).toEqual([]);
  });
});

test.describe('Ricevute con lo stesso numero', () => {
  test('due ricevute con lo stesso numero: avviso in Oggi', async ({ page }) => {
    await openApp(page);
    await setDriveDb(page, (db) => {
      const receipt = (id: string, payerName: string) => ({
        id,
        year: 2027,
        progressive: 3,
        number: '3/2027',
        issueDate: '2027-01-10',
        status: 'emessa',
        payerName,
        description: 'Quota associativa',
        amount: 30,
        paymentMethod: 'contanti',
      });
      db.receipts = [receipt('r1', 'Anna Rossi'), receipt('r2', 'Bruno Bianchi')];
    });
    await login(page);
    await waitDriveLoaded(page);
    await page
      .getByRole('navigation', { name: 'Navigazione principale' })
      .getByRole('button', { name: /^Oggi/ })
      .click();
    await page.getByText('Due ricevute con lo stesso numero: 3/2027').click(); // apre il dettaglio
    await expect(page.getByText(/Le ricevute di Anna Rossi, Bruno Bianchi hanno lo stesso numero/)).toBeVisible();
  });
});
