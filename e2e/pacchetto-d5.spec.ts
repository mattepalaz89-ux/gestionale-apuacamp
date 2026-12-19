// Pacchetto D-5: Impostazioni › Drive e backup (2b-13b) e Impostazioni › Anno e archivio (2b-13c),
// sul finto Google Drive.
// SE UN TEST FALLISCE: una di queste funzioni non fa più quello che l'utente ha chiesto. Correggi la modifica, non il test.
import { expect, test, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { SEED_MEMBERS, login, openApp, setDriveDb, waitDriveLoaded } from './helpers';

const PHONE = { width: 390, height: 844 };
const nav = (p: Page) => p.getByRole('navigation', { name: 'Navigazione principale' });
const toast = (p: Page, text: string | RegExp) => p.getByRole('status').filter({ hasText: text });
const panel = (p: Page, name: string) => p.getByRole('dialog', { name, exact: true });
const drive = (p: Page) => p.evaluate(() => JSON.parse((window as any).__drive.content));
const driveLog = (p: Page) => p.evaluate(() => ((window as any).__drive.log || []).map((l: any) => l.op));
const searchBox = (p: Page) => p.getByRole('combobox', { name: 'Cerca una funzione' });

const today = new Date();
const iso = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

async function expectNoAxeViolations(page: Page, selector: string) {
  const results = await new AxeBuilder({ page })
    .include(selector)
    .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
    .analyze();
  expect(results.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)).toEqual([]);
}

async function expectNoHorizontalScroll(page: Page) {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
}

/** Un anno 2025 già archiviato, con un socio che ha dati sanitari. */
const SEED_ARCHIVE = `db.archivedYears = [{
  id: 'arch-2025', year: 2025, archivedAt: '2026-01-02',
  summary: { initialFund: 0, totalIncome: 500, totalExpense: 200, netBalance: 300, finalTotalBalance: 300,
    finalBankBalance: 300, finalCashBalance: 0, membersCount: 1, eventsCount: 0, bookingsCount: 0 },
  transactions: [], events: [], bookings: [], gadgetOrders: [],
  membersSnapshot: [{ id: 'old1', childName: 'Socio Vecchio', allergies: 'Arachidi', notesConditions: 'BES' }],
}];`;

async function start(page: Page, section: string, seed = '') {
  await openApp(page);
  if (seed) await setDriveDb(page, new Function('db', seed) as (db: any) => void);
  await login(page);
  await waitDriveLoaded(page);
  await nav(page)
    .getByRole('button', { name: new RegExp(`^${section}( \\d+)?$`) })
    .click();
}

test.describe('Drive e backup', () => {
  test('senza accesso: invito a connettere Drive e copia sul computer con il nome di sempre', async ({ page }) => {
    await openApp(page);
    await nav(page)
      .getByRole('button', { name: /^Drive e backup$/ })
      .click();
    await expect(page.getByTestId('drive-google').getByRole('button', { name: /Connetti Google Drive/ })).toBeVisible();
    await expect(page.getByTestId('drive-restore-points')).toContainText("Fai l'accesso a Google Drive");
    const download = page.waitForEvent('download');
    await page.locator('#btn-backup-download').click();
    expect((await download).suggestedFilename()).toMatch(new RegExp(`^Backup_.+_\\d{4}_${iso(today)}\\.json$`));
  });

  test('punto di ripristino: si crea, si ripristina subito dopo la copia, «Annulla» torna indietro', async ({
    page,
  }) => {
    await start(page, 'Drive e backup');
    await page.locator('#btn-drive-create-point').click();
    await expect(toast(page, 'Punto di ripristino creato su Drive')).toBeVisible();
    // E-1: l'elenco sta in una sezione che si apre.
    await page.getByRole('button', { name: /^Torna a un punto di ripristino/ }).click();
    const manual = page.getByTestId('restore-points').getByRole('listitem').filter({ hasText: 'Creato a mano' });
    await expect(manual).toHaveCount(1);

    // Una modifica dopo il punto: la conservazione dei dati sanitari.
    await nav(page)
      .getByRole('button', { name: /^Anno e archivio$/ })
      .click();
    await page.locator('#select-archive-retention').selectOption('2');
    await expect(toast(page, 'Scelta salvata')).toBeVisible();
    await expect
      .poll(async () => (await drive(page)).profile.archiveHealthDataRetentionYears, { timeout: 15_000 })
      .toBe(2);

    await nav(page)
      .getByRole('button', { name: /^Drive e backup$/ })
      .click();
    await page.getByRole('button', { name: /^Torna a un punto di ripristino/ }).click();
    await manual.getByRole('button', { name: /^Ripristina il punto del/ }).click();
    const restored = toast(page, /Dati ripristinati dal punto del \d{2}\/\d{2}\/\d{4} alle \d{2}:\d{2}/);
    await expect(restored).toBeVisible();
    await expect
      .poll(async () => (await drive(page)).profile.archiveHealthDataRetentionYears ?? null, { timeout: 15_000 })
      .toBe(null);
    expect(await driveLog(page)).toContain('BACKUP:pre-overwrite');
    expect((await drive(page)).members.length).toBe(SEED_MEMBERS);

    await restored.getByRole('button', { name: 'Annulla' }).click();
    await expect
      .poll(async () => (await drive(page)).profile.archiveHealthDataRetentionYears, { timeout: 15_000 })
      .toBe(2);
  });

  test('«Prepara le cartelle su Drive»: sette cartelle con il collegamento e cartella salvata nel profilo', async ({
    page,
  }) => {
    await start(page, 'Drive e backup');
    await expect(page.locator('#link-drive-root')).toHaveCount(0);
    await page.locator('#btn-drive-folders').click();
    await expect(toast(page, 'Cartelle pronte su Google Drive')).toBeVisible();
    await expect(page.getByTestId('drive-folders').getByRole('link', { name: /^Apri la cartella/ })).toHaveCount(7);
    await expect(page.locator('#link-drive-root')).toHaveAttribute('href', 'https://drive.example/root');
    await expect
      .poll(async () => (await drive(page)).profile.driveRootFolderUrl, { timeout: 15_000 })
      .toBe('https://drive.example/root');
  });

  test('pagina a 390 px senza errori di accessibilità', async ({ page }) => {
    await start(page, 'Drive e backup');
    await page.locator('#btn-drive-create-point').click();
    await expect(toast(page, 'Punto di ripristino creato su Drive')).toBeVisible();
    await page.setViewportSize(PHONE);
    await page.getByRole('button', { name: /^Torna a un punto di ripristino/ }).click();
    await expect(page.getByTestId('restore-points')).toBeVisible();
    await expectNoHorizontalScroll(page);
    await expectNoAxeViolations(page, 'main');
  });
});

test.describe('Anno e archivio', () => {
  test("«Chiudi l'anno» dalla ricerca: anno non valido fermato; chiusura con copia, archivio su Drive", async ({
    page,
  }) => {
    await start(page, 'Anno e archivio');
    await expect(page.getByTestId('year-current')).toContainText('Anno 2027 in corso');
    await searchBox(page).fill("Chiudi l'anno");
    await searchBox(page).press('Enter');
    const form = panel(page, "Chiudi l'anno 2027");
    await expect(form).toContainText(`Tutti i soci (${SEED_MEMBERS}) restano in anagrafica`);
    await expect(form).toContainText('06_Archivio_Annualita_Storiche');

    const target = form.locator('#input-archive-target-year');
    await target.fill('2027');
    await form.locator('#btn-archive-fiscal-year').click();
    await expect(form).toContainText("Il nuovo anno deve venire dopo l'anno in corso");
    await expect(target).toBeFocused();
    expect((await drive(page)).archivedYears.length).toBe(0);

    await target.fill('2028');
    await expect(form.locator('#btn-archive-fiscal-year')).toHaveText('Chiudi il 2027 e passa al 2028');
    await form.locator('#btn-archive-fiscal-year').click();
    await expect(toast(page, 'Anno 2027 chiuso: ora lavori sul 2028')).toBeVisible({ timeout: 15_000 });
    await expect
      .poll(
        async () => {
          const db = await drive(page);
          return [db.profile.activeYear, db.archivedYears.length, db.archivedYears[0]?.driveFileId ?? null];
        },
        { timeout: 15_000 },
      )
      .toEqual([2028, 1, 'archivio_2027']);
    const ops = await driveLog(page);
    expect(ops).toContain('BACKUP:pre-archive');
    expect(ops).toContain('ARCHIVE:2027');
    await expect(page.getByTestId('year-current')).toContainText('Anno 2028 in corso');
    await expect(page.getByTestId('archive-row-2027')).toContainText('Su Google Drive');

    // Alleggerisci subito, «Annulla» riporta i dettagli; poi «Ricarica i dettagli da Drive».
    const row = page.getByTestId('archive-row-2027');
    await row.getByRole('button', { name: "Altre azioni per l'anno 2027" }).click();
    await page.getByRole('menuitem', { name: 'Alleggerisci: dettagli solo su Drive' }).click();
    const lightened = toast(page, 'Archivio del 2027 alleggerito');
    await expect(lightened).toBeVisible();
    await expect(row).toContainText('Solo riepilogo: dettagli su Drive');
    await expect
      .poll(async () => (await drive(page)).archivedYears[0].membersSnapshot.length, { timeout: 15_000 })
      .toBe(0);
    await lightened.getByRole('button', { name: 'Annulla' }).click();
    await expect
      .poll(async () => (await drive(page)).archivedYears[0].membersSnapshot.length, { timeout: 15_000 })
      .toBe(SEED_MEMBERS);

    await row.getByRole('button', { name: "Altre azioni per l'anno 2027" }).click();
    await page.getByRole('menuitem', { name: 'Alleggerisci: dettagli solo su Drive' }).click();
    await expect(row).toContainText('Solo riepilogo: dettagli su Drive');
    await row.getByRole('button', { name: "Altre azioni per l'anno 2027" }).click();
    await page.getByRole('menuitem', { name: 'Ricarica i dettagli da Drive' }).click();
    await expect(toast(page, 'Dettagli del 2027 ricaricati da Drive')).toBeVisible();
    await expect
      .poll(
        async () => {
          const a = (await drive(page)).archivedYears[0];
          return [a.isLightSummaryOnly, a.membersSnapshot.length];
        },
        { timeout: 15_000 },
      )
      .toEqual([false, SEED_MEMBERS]);
  });

  test("«Anonimizza ora» subito, con «Annulla»; «Cambia l'anno» apre il menu dell'anno", async ({ page }) => {
    await start(page, 'Anno e archivio', SEED_ARCHIVE);
    await expect(page.getByTestId('archive-row-2025')).toContainText('Archiviato il 02/01/2026');
    await page.locator('#btn-archive-anonymize').click();
    const done = toast(page, 'Dati sanitari anonimizzati negli archivi (schede: 1)');
    await expect(done).toBeVisible();
    await expect
      .poll(async () => (await drive(page)).archivedYears[0].membersSnapshot[0].allergies, { timeout: 15_000 })
      .toBe('');
    await done.getByRole('button', { name: 'Annulla' }).click();
    await expect
      .poll(async () => (await drive(page)).archivedYears[0].membersSnapshot[0].allergies, { timeout: 15_000 })
      .toBe('Arachidi');

    await page.locator('#btn-year-change').click();
    await expect(page.locator('#btn-header-select-year-2027')).toBeFocused();
    await page.locator('#btn-header-select-year-2028').click();
    await expect(page.getByTestId('year-current')).toContainText('Anno 2028 in corso');
    await expect.poll(async () => (await drive(page)).profile.activeYear, { timeout: 15_000 }).toBe(2028);
    expect((await drive(page)).archivedYears.length).toBe(1);
  });

  test('pagina e pannello a 390 px senza errori di accessibilità', async ({ page }) => {
    await start(page, 'Anno e archivio', SEED_ARCHIVE);
    await page.setViewportSize(PHONE);
    await expect(page.getByTestId('archive-row-2025')).toBeVisible();
    await expectNoHorizontalScroll(page);
    await expectNoAxeViolations(page, 'main');
    await page.locator('#btn-year-close-open').click();
    await expect(panel(page, "Chiudi l'anno 2027")).toBeVisible();
    await expectNoAxeViolations(page, 'dialog[open]');
  });
});
