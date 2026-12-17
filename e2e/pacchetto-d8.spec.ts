// Pacchetto D-8: uscita da Google, configurazione guidata, domande dei Moduli Google, pagine legali e guida completa.
// SE UN TEST FALLISCE: una di queste funzioni non fa più quello che l'utente ha chiesto. Correggi la modifica, non il test.
import { expect, test, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { login, loginButton, openApp, waitDriveLoaded } from './helpers';

const PHONE = { width: 390, height: 844 };
const toast = (p: Page, text: string | RegExp) => p.getByRole('status').filter({ hasText: text });
const drive = (p: Page) => p.evaluate(() => JSON.parse((window as any).__drive.content));
const nav = (p: Page) => p.getByRole('navigation', { name: 'Navigazione principale' });
const wizard = (p: Page) => p.getByRole('dialog', { name: 'Configurazione guidata' });
const questions = (p: Page) => p.getByRole('dialog', { name: 'Domande del Modulo Google' });

async function start(page: Page, section?: string) {
  await openApp(page);
  await login(page);
  await waitDriveLoaded(page);
  if (section) await nav(page).getByRole('button', { name: new RegExp(`^${section}( \\d+)?$`) }).click();
}

async function expectNoAxeViolations(page: Page, selector: string) {
  const results = await new AxeBuilder({ page }).include(selector).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze();
  expect(results.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)).toEqual([]);
}

test.describe('Uscita da Google', () => {
  test('«Annulla» non esce; «Esci e cancella i dati» riporta alla schermata di accesso', async ({ page }) => {
    await start(page);
    await page.locator('#btn-sidebar-google-logout').click();
    const dialog = page.getByRole('dialog', { name: 'Esci da Google' });
    await expect(dialog).toBeVisible();
    await expectNoAxeViolations(page, 'dialog[open]');
    await dialog.getByRole('button', { name: 'Annulla' }).click();
    await expect(dialog).toBeHidden();
    await expect(page.locator('#btn-sidebar-google-logout')).toBeVisible();

    await page.locator('#btn-sidebar-google-logout').click();
    await dialog.getByRole('button', { name: 'Esci e cancella i dati da questo computer' }).click();
    await expect(dialog).toBeHidden();
    await expect(loginButton(page)).toBeVisible();
  });
});

test.describe('Configurazione guidata', () => {
  test('salva solo i dati cambiati, con «Annulla»', async ({ page }) => {
    await start(page, 'Dati associazione');
    const before = (await drive(page)).profile;
    await page.getByRole('button', { name: /configurazione guidata/i }).first().click();
    const panel = wizard(page);
    await expect(panel.getByRole('tab', { name: "1. L'associazione" })).toHaveAttribute('aria-selected', 'true');
    await panel.getByRole('textbox', { name: "Nome dell'associazione", exact: true }).fill('ASD Guidata');
    await panel.getByRole('button', { name: 'Avanti' }).click();
    await panel.getByRole('button', { name: 'Avanti' }).click();
    await expect(panel.getByRole('tab', { name: '3. Tessere e gruppi' })).toHaveAttribute('aria-selected', 'true');
    await panel.getByRole('button', { name: 'Aggiungi un tipo di tessera' }).click();
    await expectNoAxeViolations(page, 'dialog[open]');
    await panel.getByRole('button', { name: 'Salva la configurazione' }).click();
    await expect(panel).toBeHidden();

    await expect.poll(async () => (await drive(page)).profile.name, { timeout: 15_000 }).toBe('ASD Guidata');
    const saved = (await drive(page)).profile;
    expect(saved.cardTypes.length).toBe((before.cardTypes?.length || 0) > 0 ? before.cardTypes.length + 1 : saved.cardTypes.length);
    expect(saved.onboardingCompleted).toBe(true);
    expect(saved.iban ?? '').toBe(before.iban ?? '');

    await toast(page, 'Configurazione salvata').getByRole('button', { name: 'Annulla' }).click();
    await expect.poll(async () => (await drive(page)).profile.name, { timeout: 15_000 }).toBe(before.name);
  });

  test('telefono: i passi si leggono senza scorrere di lato', async ({ page }) => {
    await start(page);
    await page.setViewportSize(PHONE);
    await page.getByRole('button', { name: 'Menu' }).click();
    await page.getByRole('dialog', { name: 'Menu' }).getByRole('button', { name: /^Dati associazione$/ }).click();
    await page.getByRole('button', { name: /configurazione guidata/i }).first().click();
    const panel = wizard(page);
    await expect(panel).toBeVisible();
    await panel.getByRole('tab', { name: '4. Categorie' }).click();
    await expect(panel.getByRole('heading', { name: 'Categorie della cassa' })).toBeVisible();
    const overflow = await page.evaluate(() => {
      const body = document.querySelector('dialog[open] .overflow-y-auto') as HTMLElement | null;
      return body ? body.scrollWidth - body.clientWidth : 0;
    });
    expect(overflow).toBeLessThanOrEqual(0);
  });
});

test.describe('Domande dei Moduli Google', () => {
  test('aggiungi, togli e ripristina si salvano subito, con «Annulla»', async ({ page }) => {
    page.on('dialog', (d) => {
      throw new Error('finestra inattesa: ' + d.message());
    });
    await start(page, 'Importa ed esporta');
    await page.locator('#btn-google-prepare-form').click();
    const panel = questions(page);
    await expect(panel).toBeVisible();
    await expectNoAxeViolations(page, 'dialog[open]');
    const titles = async () => ((await drive(page)).profile.formStandardFields || []).map((f: any) => f.title);

    // Aggiungi: domanda vuota spiegata, poi salvata su Drive
    const addForm = panel.locator('form');
    await addForm.getByRole('button', { name: 'Aggiungi la domanda' }).click();
    await expect(addForm.getByText('Scrivi la domanda')).toBeVisible();
    await addForm.getByLabel('Domanda', { exact: true }).fill('Taglia della maglietta');
    await addForm.getByLabel('Tipo di risposta').selectOption('radio');
    await addForm.getByLabel('Opzioni, separate da virgola').fill('S, M, L');
    await addForm.getByRole('button', { name: 'Aggiungi la domanda' }).click();
    await expect.poll(titles, { timeout: 15_000 }).toContain('Taglia della maglietta');
    const added = ((await drive(page)).profile.formStandardFields as any[]).find((f) => f.title === 'Taglia della maglietta');
    expect(added.options).toEqual(['S', 'M', 'L']);

    // Togli con «Annulla»
    await panel.getByRole('button', { name: 'Togli «Taglia della maglietta»' }).click();
    await expect.poll(titles, { timeout: 15_000 }).not.toContain('Taglia della maglietta');
    await toast(page, 'Domanda «Taglia della maglietta» tolta').getByRole('button', { name: 'Annulla' }).click();
    await expect.poll(titles, { timeout: 15_000 }).toContain('Taglia della maglietta');

    // Ripristina le predefinite con «Annulla»
    const withCustom = (await titles()).length;
    await panel.getByRole('button', { name: 'Ripristina le domande predefinite' }).click();
    await expect.poll(titles, { timeout: 15_000 }).not.toContain('Taglia della maglietta');
    await toast(page, 'Domande predefinite ripristinate').getByRole('button', { name: 'Annulla' }).click();
    await expect.poll(async () => (await titles()).length, { timeout: 15_000 }).toBe(withCustom);
  });
});

test.describe('Pagine legali', () => {
  test('dal menu: pannello con Privacy e Termini come schede', async ({ page }) => {
    await start(page);
    await page.getByRole('link', { name: 'Privacy' }).first().click();
    const privacy = page.getByRole('dialog', { name: 'Informativa sulla privacy e permessi Google' });
    await expect(privacy).toBeVisible();
    await expect(privacy.getByText('https://www.googleapis.com/auth/drive.file')).toBeVisible();
    await privacy.getByRole('tab', { name: 'Termini' }).click();
    await expect(page.getByRole('dialog', { name: 'Termini di servizio e licenza' })).toBeVisible();
    await expectNoAxeViolations(page, 'dialog[open]');
  });

  test('/termini aperto direttamente: pagina intera e «Torna al gestionale»', async ({ page }) => {
    await page.goto('/termini');
    await expect(page.getByRole('heading', { level: 1, name: 'Termini di servizio e licenza' })).toBeVisible();
    await page.getByRole('tab', { name: 'Privacy' }).click();
    await expect(page).toHaveURL(/\/privacy$/);
    await page.getByRole('button', { name: 'Torna al gestionale' }).click();
    await expect(page).toHaveURL(/\/$/);
    await expect(loginButton(page)).toBeVisible();
  });
});

test.describe('Guida completa', () => {
  test('ricerca, una pagina sola e «Apri»', async ({ page }) => {
    await start(page);
    await page.getByRole('button', { name: 'Guida della pagina' }).click();
    await page.getByRole('dialog', { name: 'Guida della pagina' }).getByRole('button', { name: 'Guida completa' }).click();
    const guide = page.getByRole('dialog', { name: 'Guida completa' });
    await expect(guide).toBeVisible();
    await expect(guide.getByRole('heading', { name: 'Soci', exact: true })).toBeVisible();

    await guide.getByLabel('Cerca nella guida').fill('ricevut');
    await expect(guide.getByRole('heading', { name: 'Ricevute', exact: true })).toBeVisible();
    await expect(guide.getByRole('heading', { name: 'Bandi', exact: true })).toHaveCount(0);
    await guide.getByLabel('Cerca nella guida').fill('zzzqqq');
    await expect(guide.getByText('Nessuna riga della guida contiene «zzzqqq».')).toBeVisible();

    await guide.getByLabel('Cerca nella guida').fill('');
    await guide.getByLabel('Pagina').selectOption({ label: 'Cassa' });
    await expect(guide.getByRole('heading', { level: 3 })).toHaveCount(1);
    await expectNoAxeViolations(page, 'dialog[open]');
    await guide.getByRole('button', { name: 'Apri Cassa' }).click();
    await expect(guide).toBeHidden();
    await expect(page.getByRole('heading', { level: 1, name: 'Cassa', exact: true })).toBeVisible();
  });
});
