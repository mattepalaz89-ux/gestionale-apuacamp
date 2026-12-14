// Redesign tappa 2b-6b — "Modulo da firmare" (SOC-19) nel pannello laterale: stato del modulo, anteprima uguale al PDF,
// "Scarica PDF", "Stampa" del solo modulo, "Invia con Gmail" e modello per tutti i soci (finto Google Drive e finto Gmail).
// SE UN TEST FALLISCE: un comando del modulo da firmare non funziona più come prima. Correggi la modifica, non il test.
import { expect, test, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { login, openApp, setDriveDb, waitDriveLoaded } from './helpers';

const PHONE = { width: 390, height: 844 };
const TITLE = 'Modulo da firmare di Anna Rossi';
const PDF_NAME = 'Riepilogo_Dati_e_Consensi_Anna_Rossi_2027.pdf';

const nav = (p: Page) => p.getByRole('navigation', { name: 'Navigazione principale' });
const panel = (p: Page) => p.getByRole('dialog', { name: TITLE, exact: true });
const toast = (p: Page, text: string | RegExp) => p.getByRole('status').filter({ hasText: text });
const driveMember = (p: Page) =>
  p.evaluate(() => JSON.parse((window as any).__drive.content).members.find((m: any) => m.id === 'm0'));
const driveProfile = (p: Page) => p.evaluate(() => JSON.parse((window as any).__drive.content).profile);
const gmail = (p: Page) => p.evaluate(() => ((window as any).__drive.gmail || []) as any[]);

async function startOnMembers(page: Page, query = '') {
  await openApp(page, query);
  await setDriveDb(page, (db) => {
    db.members[0] = {
      ...db.members[0],
      childName: 'Anna Rossi',
      parentName: 'Paola Rossi',
      parentEmail: 'paola@example.com',
      signedFormEmailSent: false,
      signedFormSentAt: '',
      formSignedAndArchived: false,
    };
  });
  await login(page);
  await waitDriveLoaded(page);
  await nav(page)
    .getByRole('button', { name: /^Soci \d+$/ })
    .click();
  await expect(page.getByTestId('members-registry')).toBeVisible();
}

async function openFromRow(page: Page) {
  await page.getByRole('button', { name: 'Altre azioni per Anna Rossi' }).first().click();
  await page.getByRole('menuitem', { name: 'Modulo da firmare' }).click();
  await expect(panel(page)).toBeVisible();
}

async function expectNoAxeViolations(page: Page, selector: string) {
  const results = await new AxeBuilder({ page })
    .include(selector)
    .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
    .analyze();
  expect(results.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)).toEqual([]);
}

test.describe('Modulo da firmare (computer)', () => {
  test('dalla riga: anteprima del modulo; le caselle dello stato si salvano su Drive', async ({ page }) => {
    await startOnMembers(page);
    await openFromRow(page);
    const preview = panel(page).getByRole('img', { name: /^Modulo da firmare di Anna Rossi: dati del socio/ });
    await expect(preview).toBeVisible();
    expect(await preview.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBe(1240);

    const emailSent = panel(page).getByRole('checkbox', { name: 'Email per la firma inviata' });
    const signed = panel(page).getByRole('checkbox', { name: 'Modulo firmato e archiviato' });
    await emailSent.check();
    await expect(panel(page).getByText(/^Inviata il \d{1,2}\/\d{1,2}\/\d{4}$/)).toBeVisible();
    await signed.check();
    await expect.poll(async () => (await driveMember(page)).formSignedAndArchived, { timeout: 10_000 }).toBe(true);
    const saved = await driveMember(page);
    expect(saved.signedFormEmailSent).toBe(true);
    expect(saved.signedFormSentAt).toMatch(/^\d{1,2}\/\d{1,2}\/\d{4}$/);

    await emailSent.uncheck();
    await expect(panel(page).getByText(/^Inviata il/)).toHaveCount(0);
    await expect.poll(async () => (await driveMember(page)).signedFormEmailSent, { timeout: 10_000 }).toBe(false);
    expect((await driveMember(page)).signedFormSentAt).toBeUndefined();
  });

  test('dalla scheda del socio; "Scarica PDF" scarica il modulo; "Stampa" stampa solo il modulo', async ({ page }) => {
    await startOnMembers(page);
    await page.getByRole('button', { name: 'Apri la scheda di Anna Rossi' }).first().click();
    await page
      .getByRole('dialog', { name: 'Anna Rossi', exact: true })
      .getByRole('button', { name: 'Modulo da firmare', exact: true })
      .click();
    await expect(panel(page)).toBeVisible();

    const [download] = await Promise.all([
      page.waitForEvent('download'),
      panel(page).getByRole('button', { name: 'Scarica PDF' }).click(),
    ]);
    expect(download.suggestedFilename()).toBe(PDF_NAME);

    await panel(page).getByRole('button', { name: 'Stampa' }).click();
    const frameImg = page.frameLocator('#print-frame').locator('img');
    await expect(frameImg).toHaveAttribute('src', /^data:image\/jpeg/);
    await expect(frameImg).toHaveAttribute('alt', PDF_NAME.replace('.pdf', ''));
  });

  test('"Invia con Gmail": email obbligatoria, invio con il PDF allegato, socio aggiornato', async ({ page }) => {
    await startOnMembers(page);
    await openFromRow(page);
    await panel(page).getByRole('button', { name: 'Invia con Gmail' }).click();
    const form = panel(page).getByRole('form', { name: 'Invia con Gmail' });
    const to = form.getByLabel('Email del genitore');
    await expect(to).toHaveValue('paola@example.com');
    await expect(form.getByLabel('Oggetto')).toHaveValue(/Modulo Riepilogo Dati e Consensi da Firmare per Anna Rossi$/);
    await expect(form.getByLabel('Messaggio')).toHaveValue(/^Gentile Paola Rossi,/);
    await expect(form.getByText(`Allegato: ${PDF_NAME}`)).toBeVisible();

    await to.fill('paola.example.com');
    await form.getByRole('button', { name: 'Invia email' }).click();
    await expect(form.getByText('Scrivi l’email del genitore (per esempio nome@esempio.it).')).toBeVisible();
    await expect(to).toBeFocused();
    expect(await gmail(page)).toEqual([]);

    await to.fill('nuova@example.org');
    await form.getByRole('button', { name: 'Invia email' }).click();
    await expect(toast(page, 'Email inviata a nuova@example.org')).toBeVisible();
    await expect(form).toHaveCount(0);
    const [sent] = await gmail(page);
    expect(sent.to).toBe('nuova@example.org');
    expect(sent.attachment).toBe(PDF_NAME);
    expect(sent.attachmentType).toBe('application/pdf');
    expect(sent.attachmentSize).toBeGreaterThan(10_000);
    await expect(panel(page).getByRole('checkbox', { name: 'Email per la firma inviata' })).toBeChecked();
    await expect.poll(async () => (await driveMember(page)).parentEmail, { timeout: 10_000 }).toBe('nuova@example.org');
    expect((await driveMember(page)).signedFormEmailSent).toBe(true);
  });

  test('Gmail non risponde: errore nel pannello, testo conservato, il secondo invio riesce', async ({ page }) => {
    await startOnMembers(page, 'gmailFail=1');
    await openFromRow(page);
    await panel(page).getByRole('button', { name: 'Invia con Gmail' }).click();
    const form = panel(page).getByRole('form', { name: 'Invia con Gmail' });
    await form.getByLabel('Messaggio').fill('Ciao Paola, ecco il modulo.');
    await form.getByRole('button', { name: 'Invia email' }).click();
    await expect(form.getByRole('alert')).toHaveText('Email non inviata: Gmail non raggiungibile');
    await expect(form.getByLabel('Messaggio')).toHaveValue('Ciao Paola, ecco il modulo.');
    expect((await driveMember(page)).signedFormEmailSent).toBe(false);

    await form.getByRole('button', { name: 'Invia email' }).click();
    await expect(toast(page, 'Email inviata a paola@example.com')).toBeVisible();
    expect((await gmail(page))[0].body).toBe('Ciao Paola, ecco il modulo.');
  });

  test('"Modifica il modello per tutti i soci": salvato su Drive e usato subito', async ({ page }) => {
    await startOnMembers(page);
    await openFromRow(page);
    await panel(page).getByRole('button', { name: 'Invia con Gmail' }).click();
    await panel(page).getByRole('button', { name: 'Modifica il modello per tutti i soci' }).click();
    const tpl = panel(page).getByRole('form', { name: 'Modello per tutti i soci' });
    await expect(tpl.getByText(/Puoi usare: \{\{socio\}\}/)).toBeVisible();
    await tpl.getByLabel('Oggetto del modello').fill('Modulo da firmare per {{socio}}');
    await tpl.getByLabel('Testo del modello').fill('Gentile {{genitore}}, firma il modulo di {{socio}}.');
    await tpl.getByRole('button', { name: 'Salva il modello' }).click();

    await expect(toast(page, 'Modello salvato: lo useranno anche i prossimi soci')).toBeVisible();
    const form = panel(page).getByRole('form', { name: 'Invia con Gmail' });
    await expect(form.getByLabel('Oggetto')).toHaveValue('Modulo da firmare per Anna Rossi');
    await expect(form.getByLabel('Messaggio')).toHaveValue('Gentile Paola Rossi, firma il modulo di Anna Rossi.');
    await expect
      .poll(async () => (await driveProfile(page)).emailTemplates?.modulo_iscrizione_da_firmare?.subjectTemplate, {
        timeout: 10_000,
      })
      .toBe('Modulo da firmare per {{socio}}');
    const templates = (await driveProfile(page)).emailTemplates;
    expect(templates.ricevuta_tessera.subjectTemplate).toContain('{{');
  });

  test('accessibilità del pannello e della sezione Gmail (axe)', async ({ page }) => {
    await startOnMembers(page);
    await openFromRow(page);
    await expect(panel(page).getByRole('img')).toBeVisible();
    await expectNoAxeViolations(page, 'dialog[open]');
    await panel(page).getByRole('button', { name: 'Invia con Gmail' }).click();
    await expectNoAxeViolations(page, 'dialog[open]');
  });
});

test.describe('Modulo da firmare (telefono)', () => {
  test('pannello a tutto schermo, anteprima e pulsanti nello schermo, nessuno scorrimento orizzontale; axe', async ({
    page,
  }) => {
    await startOnMembers(page);
    await page.setViewportSize(PHONE);
    await openFromRow(page);
    await expect(panel(page).getByRole('img')).toBeVisible();
    expect((await panel(page).boundingBox())?.width).toBe(PHONE.width);
    expect(await panel(page).evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0);
    const img = await panel(page).getByRole('img').boundingBox();
    expect((img?.x ?? 0) + (img?.width ?? 0)).toBeLessThanOrEqual(PHONE.width);
    await panel(page).getByRole('button', { name: 'Invia con Gmail' }).click();
    expect(await panel(page).evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0);
    await expectNoAxeViolations(page, 'dialog[open]');
  });
});
