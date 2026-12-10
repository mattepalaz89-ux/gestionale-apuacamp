// Redesign tappa 2a — Navigazione nuova nell'app vera (finto Google Drive).
// SE UN TEST FALLISCE: una pagina non è più raggiungibile, un comando non si apre o un id
// conservato compare due volte. Correggi la modifica, non il test.
import { expect, test, type Page } from '@playwright/test';
import { login, openApp, waitDriveLoaded } from './helpers';
import { SECTIONS } from '../src/navigation/sections';
import { t } from '../src/i18n';

// Le prove partono a 1280 × 900 (playwright.config.ts): larghezza da computer.
const PHONE = { width: 390, height: 844 };

const TITLES = SECTIONS.map((s) => ({ id: s.id, title: t(s.titleKey) }));

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** Voce di menu: il titolo, seguito dal numero quando c'è. */
const itemName = (title: string) => new RegExp(`^${escape(title)}( \\d+)?$`);

const sidebar = (p: Page) => p.getByRole('navigation', { name: 'Navigazione principale' });
const bottomBar = (p: Page) => p.getByRole('navigation', { name: 'Navigazione rapida' });
const searchBox = (p: Page) => p.getByRole('combobox', { name: 'Cerca una funzione' });
const pageTitle = (p: Page, title: string) => p.getByRole('heading', { level: 1, name: title, exact: true });
const phoneMenu = (p: Page) => p.getByRole('dialog', { name: 'Menu' });

async function start(page: Page) {
  await openApp(page);
  await login(page);
  await waitDriveLoaded(page);
}

/** Id che devono esistere al massimo una volta in qualsiasi larghezza. */
const KEPT_IDS = [
  'drive-loading-overlay',
  'other-tab-overlay',
  'local-db-error-banner',
  'conflict-overwrite-warning',
  'btn-header-year-picker',
  'btn-header-undo',
  'btn-header-redo',
  'btn-header-connect-local-file',
  'btn-header-save-local-file',
  'btn-sidebar-google-login',
  'btn-sidebar-google-logout',
  'btn-sidebar-gmail-permissions',
  'sidebar-google-account-box',
];

async function expectIdsUnique(page: Page) {
  for (const id of KEPT_IDS) {
    expect(await page.locator(`[id="${id}"]`).count(), id).toBeLessThanOrEqual(1);
  }
  const years = await page.locator('[id^="btn-header-select-year-"]').evaluateAll((els) => els.map((e) => e.id));
  expect(new Set(years).size, 'voci del menu anno').toBe(years.length);
}

test.describe('Computer (1280 px)', () => {
  test('ogni sezione si apre dalla barra laterale e dalla ricerca', async ({ page }) => {
    test.setTimeout(120_000);
    await start(page);
    await expect(bottomBar(page)).toBeHidden();
    for (const { title } of TITLES) {
      const item = sidebar(page).getByRole('button', { name: itemName(title) });
      await item.click();
      await expect(pageTitle(page, title)).toBeVisible();
      await expect(item).toHaveAttribute('aria-current', 'page');
    }
    for (const { title } of TITLES) {
      await searchBox(page).fill(title);
      await searchBox(page).press('Enter');
      await expect(pageTitle(page, title)).toBeVisible();
    }
  });

  test('ricerca "incasso": si apre il modulo nuovo movimento di Cassa', async ({ page }) => {
    await start(page);
    await searchBox(page).fill('incasso');
    await searchBox(page).press('Enter');
    await expect(pageTitle(page, 'Cassa')).toBeVisible();
    await expect(page.locator('#input-cashflow-new-amount')).toBeVisible();
  });

  test('ricerca "cambia anno": si apre il menu dell\'anno', async ({ page }) => {
    await start(page);
    const year = ((await page.locator('#btn-header-year-picker').textContent()) || '').match(/\d{4}/)?.[0];
    expect(year).toBeTruthy();
    await searchBox(page).fill('cambia anno');
    await searchBox(page).press('Enter');
    await expect(page.locator(`#btn-header-select-year-${year}`)).toBeVisible();
  });

  test('tornando in Cassa senza la ricerca il modulo non si riapre da solo', async ({ page }) => {
    await start(page);
    await searchBox(page).fill('incasso');
    await searchBox(page).press('Enter');
    const amount = page.locator('#input-cashflow-new-amount');
    await expect(amount).toBeVisible();
    // "Annulla" del modulo (quello accanto a "Salva Movimento").
    await page.locator('form').filter({ has: amount }).getByRole('button', { name: 'Annulla', exact: true }).click();
    await expect(amount).toHaveCount(0);
    await sidebar(page).getByRole('button', { name: itemName('Soci') }).click();
    // La pagina Cassa deve sparire davvero (Soci si carica dopo un attimo) prima di tornarci.
    await expect(page.locator('#btn-cashflow-add-transaction')).toHaveCount(0);
    await sidebar(page).getByRole('button', { name: itemName('Cassa') }).click();
    await expect(pageTitle(page, 'Cassa')).toBeVisible();
    await expect(page.locator('#btn-cashflow-add-transaction')).toBeVisible();
    await page.waitForTimeout(500);
    await expect(page.locator('#input-cashflow-new-amount')).toHaveCount(0);
  });

  test('gli id conservati compaiono una volta sola, anche col menu dell\'anno aperto', async ({ page }) => {
    await start(page);
    await expectIdsUnique(page);
    await page.locator('#btn-header-year-picker').click();
    await expectIdsUnique(page);
  });

  test('da Andamento, "Anagrafica" del riepilogo soci porta a Soci', async ({ page }) => {
    await start(page);
    await expect(pageTitle(page, 'Andamento')).toBeVisible();
    await page.getByRole('main').getByRole('button', { name: 'Anagrafica', exact: true }).click();
    await expect(pageTitle(page, 'Soci')).toBeVisible();
  });

  test('"Guida della pagina" in Cassa e poi la guida completa', async ({ page }) => {
    await start(page);
    await sidebar(page).getByRole('button', { name: itemName('Cassa') }).click();
    await page.getByRole('button', { name: 'Guida della pagina' }).click();
    const panel = page.getByRole('dialog', { name: 'Guida della pagina' });
    await expect(panel).toBeVisible();
    await panel.getByRole('button', { name: 'Guida completa' }).click();
    await expect(panel).toBeHidden();
    await expect(page.getByRole('heading', { name: /Manuale Operativo Completo/ })).toBeVisible();
  });

  test('la vecchia casella "Cerca socio, tessera…" non c\'è più', async ({ page }) => {
    await start(page);
    await expect(page.getByPlaceholder(/Cerca socio, tessera/)).toHaveCount(0);
  });
});

test.describe('Telefono (390 px)', () => {
  test('barra in basso al posto della barra laterale; ogni sezione dal Menu', async ({ page }) => {
    test.setTimeout(120_000);
    await start(page);
    await page.setViewportSize(PHONE);
    await expect(sidebar(page)).toBeHidden();
    await expect(bottomBar(page)).toBeVisible();
    await expect(bottomBar(page).getByRole('button')).toHaveCount(5);
    for (const { title } of TITLES) {
      await bottomBar(page).getByRole('button', { name: 'Menu' }).click();
      await expect(phoneMenu(page)).toBeVisible();
      await phoneMenu(page).getByRole('button', { name: itemName(title) }).click();
      await expect(phoneMenu(page)).toBeHidden();
      await expect(pageTitle(page, title)).toBeVisible();
    }
  });

  test('"Incasso" apre Cassa con il modulo nuovo movimento', async ({ page }) => {
    await start(page);
    await page.setViewportSize(PHONE);
    await bottomBar(page).getByRole('button', { name: 'Incasso' }).click();
    await expect(pageTitle(page, 'Cassa')).toBeVisible();
    await expect(page.locator('#input-cashflow-new-amount')).toBeVisible();
  });

  test('gli id conservati compaiono una volta sola, col menu aperto', async ({ page }) => {
    await start(page);
    await page.setViewportSize(PHONE);
    await expectIdsUnique(page);
    await bottomBar(page).getByRole('button', { name: 'Menu' }).click();
    await expect(phoneMenu(page)).toBeVisible();
    await expectIdsUnique(page);
    await phoneMenu(page).locator('#btn-header-year-picker').click();
    await expectIdsUnique(page);
  });

  test('con la scheda in sola lettura la barra in basso non si può usare', async ({ context }) => {
    const first = await context.newPage();
    await start(first);
    const second = await context.newPage();
    await second.setViewportSize(PHONE);
    await second.goto('/');
    await expect(second.locator('#other-tab-overlay')).toBeVisible({ timeout: 10_000 });
    await expect(
      bottomBar(second).getByRole('button', { name: 'Eventi' }).click({ timeout: 1500 }),
    ).rejects.toThrow();
  });
});
