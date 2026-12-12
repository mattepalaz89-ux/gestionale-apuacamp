// Redesign tappa 2b-5a — pagina Soci: testata con il menu "Altro", pannello Modulo Google, filtri, elenco
// (tabella su computer, lista su telefono), stati che si cambiano con un clic, 50 soci alla volta (finto Google Drive).
// SE UN TEST FALLISCE: un comando, un filtro o un salvataggio della pagina Soci non funziona più come prima.
// Correggi la modifica, non il test.
import { expect, test, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { login, openApp, setDriveDb, waitDriveLoaded } from './helpers';

const PHONE = { width: 390, height: 844 };
const LONG_NAME = 'Maria Antonietta Benedetta Caterina Domitilla Elisabetta Rossi';

const header = (p: Page) => p.getByTestId('members-header');
const registry = (p: Page) => p.getByTestId('members-registry');
const pageTitle = (p: Page, title: string) => p.getByRole('heading', { level: 1, name: title, exact: true });
const nav = (p: Page) => p.getByRole('navigation', { name: 'Navigazione principale' });
const toast = (p: Page, text: string | RegExp) => p.getByRole('status').filter({ hasText: text });
/** Il socio salvato sul finto Drive. */
const driveMember = (p: Page, id: string) =>
  p.evaluate((mid) => JSON.parse((window as any).__drive.content).members.find((m: any) => m.id === mid), id);

/** Tre soci riconoscibili al posto dei primi tre dell'anagrafica di prova (250 in tutto). */
async function startOnMembers(page: Page) {
  await openApp(page);
  await setDriveDb(page, (db) => {
    db.members[0] = {
      ...db.members[0],
      childName: 'Anna Rossi',
      childFiscalCode: 'RSSNNA16A41F023X',
      parentName: 'Paola Rossi',
      allergies: 'Arachidi',
      isPaid: false,
      signedFormEmailSent: false,
      signedFormSentAt: '',
      formSignedAndArchived: false,
    };
    db.members[1] = {
      ...db.members[1],
      childName: 'Bruno Adulto',
      isMinor: false,
      voucherBalance: 15,
      photoConsent: false,
    };
    db.members[2] = {
      ...db.members[2],
      childName: 'Maria Antonietta Benedetta Caterina Domitilla Elisabetta Rossi',
      parentEmail: 'indirizzo.email.lunghissimo.del.genitore.per.la.prova@example.com',
    };
  });
  await login(page);
  await waitDriveLoaded(page);
  await nav(page)
    .getByRole('button', { name: /^Soci \d+$/ })
    .click();
  await expect(pageTitle(page, 'Soci')).toBeVisible();
  await expect(registry(page)).toBeVisible();
}

async function expectNoAxeViolations(page: Page, selector: string) {
  const results = await new AxeBuilder({ page })
    .include(selector)
    .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
    .analyze();
  expect(results.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)).toEqual([]);
}

test.describe('Soci (computer)', () => {
  test('testata: "Nuovo socio" apre la finestra, il menu "Altro" ha i comandi del vecchio cassetto', async ({
    page,
  }) => {
    await startOnMembers(page);
    await expect(page.locator('#btn-members-toggle-import-drawer')).toHaveCount(0);
    await header(page).getByRole('button', { name: 'Altro' }).click();
    const menu = page.getByRole('menu');
    for (const name of [
      'Modulo Google soci…',
      'Importa soci da Excel o CSV',
      'Scarica il modello Excel vuoto',
      'Esporta i soci mostrati in CSV',
      'Modello della tessera digitale',
      "Svuota l'anagrafica",
    ]) {
      await expect(menu.getByRole('menuitem', { name })).toBeVisible();
    }
    await expect(page.locator('#btn-open-digital-card-designer')).toBeVisible();
    await page.keyboard.press('Escape');

    await page.locator('#btn-members-new-member').click();
    await expect(page.getByText('Iscrivi Nuovo Socio')).toBeVisible();
  });

  test('filtri: ricerca, stato e "Togli i filtri"', async ({ page }) => {
    await startOnMembers(page);
    await expect(registry(page)).toContainText('250 soci');
    await page.locator('#input-members-search').fill('ROSSI');
    await expect(registry(page)).toContainText('2 di 250 soci');
    await page.locator('#input-members-search').fill('');
    await page.locator('#select-members-status-filter').selectOption({ label: 'Quota da pagare' });
    await expect(registry(page)).toContainText('1 di 250 soci');
    await expect(registry(page).getByRole('button', { name: 'Anna Rossi', exact: true })).toBeVisible();
    await page.locator('#select-members-status-filter').selectOption({ label: 'Senza consenso foto' });
    await expect(registry(page).getByRole('button', { name: 'Bruno Adulto', exact: true })).toBeVisible();
    await registry(page).getByRole('button', { name: 'Togli i filtri' }).first().click();
    await expect(registry(page)).toContainText('250 soci');
  });

  test('riga: quota, mail per la firma e modulo firmato arrivano su Drive; "Copia" copia il codice fiscale', async ({
    page,
    context,
  }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await startOnMembers(page);
    await registry(page).getByRole('button', { name: 'Da pagare, Anna Rossi' }).click();
    await expect.poll(async () => (await driveMember(page, 'm0')).isPaid, { timeout: 15_000 }).toBe(true);
    await expect(registry(page).getByRole('button', { name: 'Pagata, Anna Rossi' })).toBeVisible();

    await page.locator('#btn-toggle-form-email-m0').click();
    await expect.poll(async () => (await driveMember(page, 'm0')).signedFormEmailSent, { timeout: 15_000 }).toBe(true);
    await expect(page.locator('#btn-toggle-form-email-m0')).toContainText('Mail firma inviata');
    await page.locator('#btn-toggle-form-signed-m0').click();
    await expect
      .poll(async () => (await driveMember(page, 'm0')).formSignedAndArchived, { timeout: 15_000 })
      .toBe(true);

    await registry(page).getByRole('button', { name: 'Copia codice fiscale di Anna Rossi' }).click();
    await expect(toast(page, 'Codice fiscale copiato')).toBeVisible();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('RSSNNA16A41F023X');
  });

  test('250 soci: 50 alla volta, "Mostra altri"; un filtro riporta il conteggio giusto', async ({ page }) => {
    await startOnMembers(page);
    await expect(registry(page)).toContainText('Ne vedi 50 su 250');
    await expect(page.locator('[id^="btn-member-quick-info-name-"]')).toHaveCount(50);
    await registry(page).getByRole('button', { name: 'Mostra altri 50' }).click();
    await expect(page.locator('[id^="btn-member-quick-info-name-"]')).toHaveCount(100);
    await page.locator('#input-members-search').fill('rossi');
    await expect(page.locator('[id^="btn-member-quick-info-name-"]')).toHaveCount(2);
    await expect(registry(page).getByRole('button', { name: /Mostra altri/ })).toHaveCount(0);
  });

  test('"Rinnovi e Tessera 365" apre la vista dei rinnovi e si torna all\'elenco', async ({ page }) => {
    await startOnMembers(page);
    await page.locator('#btn-members-open-renewals').click();
    await expect(page.getByText(/Emissione Tessere, Rinnovi/)).toBeVisible();
    await expect(registry(page)).toHaveCount(0);
    await page.getByRole('button', { name: "Torna all'elenco dei soci" }).click();
    await expect(registry(page)).toBeVisible();
  });

  test('"Modulo Google soci…" apre il pannello; "Svuota l\'anagrafica" chiede conferma e Annulla non cambia niente', async ({
    page,
  }) => {
    await startOnMembers(page);
    await header(page).getByRole('button', { name: 'Altro' }).click();
    await page.getByRole('menuitem', { name: 'Modulo Google soci…' }).click();
    const panel = page.getByRole('dialog', { name: 'Modulo Google soci' });
    await expect(panel.getByLabel('ID o link del modulo')).toBeVisible();
    await expect(panel.getByRole('button', { name: 'Sincronizza le risposte' })).toBeVisible();
    await panel.getByRole('button', { name: 'Chiudi' }).click();
    await expect(panel).toBeHidden();

    await header(page).getByRole('button', { name: 'Altro' }).click();
    await page.getByRole('menuitem', { name: "Svuota l'anagrafica" }).click();
    const confirm = page.getByRole('dialog', { name: "Svuotare l'anagrafica?" });
    await expect(confirm).toContainText('Togli tutti i 250 soci');
    await confirm.getByRole('button', { name: 'Annulla' }).click();
    await expect(confirm).toBeHidden();
    await expect(registry(page)).toContainText('250 soci');
  });

  test('ricerca delle funzioni: "aggiungi socio" e "modulo google" aprono il comando', async ({ page }) => {
    await startOnMembers(page);
    await nav(page)
      .getByRole('button', { name: /^Cassa/ })
      .click();
    await expect(pageTitle(page, 'Cassa')).toBeVisible();
    await page.getByRole('combobox', { name: 'Cerca una funzione' }).fill('aggiungi socio');
    await page.getByRole('option', { name: 'Aggiungi socio Soci' }).click();
    await expect(page.getByText('Iscrivi Nuovo Socio')).toBeVisible();

    await page
      .locator('form')
      .filter({ hasText: 'Salva Tesserato' })
      .getByRole('button', { name: 'Annulla', exact: true })
      .click();
    await expect(page.getByText('Iscrivi Nuovo Socio')).toHaveCount(0);
    // Tornando a Soci dal menu la finestra non si riapre (pageRequest).
    await nav(page)
      .getByRole('button', { name: /^Cassa/ })
      .click();
    await nav(page)
      .getByRole('button', { name: /^Soci \d+$/ })
      .click();
    await expect(registry(page)).toBeVisible();
    await expect(page.getByText('Iscrivi Nuovo Socio')).toHaveCount(0);
    await page.getByRole('combobox', { name: 'Cerca una funzione' }).fill('modulo google');
    await page.getByRole('option', { name: 'Modulo Google soci Soci' }).click();
    await expect(page.getByRole('dialog', { name: 'Modulo Google soci' })).toBeVisible();
  });

  test('accessibilità di testata ed elenco (axe)', async ({ page }) => {
    await startOnMembers(page);
    await expectNoAxeViolations(page, '[data-testid="members-header"]');
    await expectNoAxeViolations(page, '[data-testid="members-registry"]');
  });
});

test.describe('Soci (telefono)', () => {
  test('lista senza tabella, "Filtri", menu della riga; nessuno scorrimento orizzontale', async ({ page }) => {
    await startOnMembers(page);
    await page.setViewportSize(PHONE);
    await expect(registry(page).locator('table')).toHaveCount(0);
    await expect(registry(page).getByRole('button', { name: LONG_NAME, exact: true })).toBeVisible();
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);

    await registry(page).getByRole('button', { name: 'Filtri' }).click();
    await expect(page.locator('#select-members-status-filter')).toBeVisible();

    await registry(page).getByRole('button', { name: 'Altre azioni per Anna Rossi' }).click();
    await page.getByRole('menuitem', { name: 'Segna quota pagata' }).click();
    await expect.poll(async () => (await driveMember(page, 'm0')).isPaid, { timeout: 15_000 }).toBe(true);
    await expectNoAxeViolations(page, '[data-testid="members-registry"]');
  });
});
