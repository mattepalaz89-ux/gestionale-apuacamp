// Pacchetto D-6: Impostazioni › Importa ed esporta (2b-13d) e Impostazioni › Ricevute ed email (2b-13e),
// sul finto Google Drive.
// SE UN TEST FALLISCE: una di queste funzioni non fa più quello che l'utente ha chiesto. Correggi la modifica, non il test.
import { expect, test, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { SEED_MEMBERS, driveMembers, login, openApp, setDriveDb, waitDriveLoaded } from './helpers';

const PHONE = { width: 390, height: 844 };
const nav = (p: Page) => p.getByRole('navigation', { name: 'Navigazione principale' });
const toast = (p: Page, text: string | RegExp) => p.getByRole('status').filter({ hasText: text });
const drive = (p: Page) => p.evaluate(() => JSON.parse((window as any).__drive.content));
const driveLog = (p: Page) => p.evaluate(() => ((window as any).__drive.log || []).map((l: any) => l.op));

async function expectNoAxeViolations(page: Page, selector: string, exclude: string[] = []) {
  let builder = new AxeBuilder({ page }).include(selector).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']);
  for (const e of exclude) builder = builder.exclude(e);
  const results = await builder.analyze();
  expect(results.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)).toEqual([]);
}

async function expectNoHorizontalScroll(page: Page) {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
}

async function start(page: Page, section: string, seed = '') {
  await openApp(page);
  if (seed) await setDriveDb(page, new Function('db', seed) as (db: any) => void);
  await login(page);
  await waitDriveLoaded(page);
  await nav(page)
    .getByRole('button', { name: new RegExp(`^${section}( \\d+)?$`) })
    .click();
}

const SOCI_HEADER = ['Nome Bimbo/a', 'Data Nascita', 'Luogo Nascita', 'Gruppo', 'CF Bimbo', 'Residenza', 'Genitore'];
/** Un foglio Google «Iscrizioni web» con due soci, e uno vuoto. */
async function seedSheets(page: Page) {
  await page.addInitScript(
    ({ header }) => {
      (window as any).__sheets = {
        '1IscrizioniWebAbCdEfGhIjKlMn': {
          title: 'Iscrizioni web',
          tabs: {
            Riepilogo: [['Totale', '2']],
            Anagrafica_Soci: [
              header,
              ['Lia Neri', '01/02/2017', 'Massa', '6-11', '', 'Via Uno', 'Rita Neri'],
              ['Ugo Neri', '03/04/2015', 'Massa', '6-11', '', 'Via Uno', 'Rita Neri'],
            ],
          },
        },
        '1FoglioVuotoAbCdEfGhIjKlMnOp': { title: 'Vuoto', tabs: { Foglio1: [] } },
      };
    },
    { header: SOCI_HEADER },
  );
}

test.describe('Importa ed esporta', () => {
  test('esporta e modelli: i file si scaricano con i nomi di sempre', async ({ page }) => {
    await start(page, 'Importa ed esporta');
    const accounting = page.waitForEvent('download');
    await page.locator('#btn-export-accounting').click();
    expect((await accounting).suggestedFilename()).toMatch(/\.xlsx$/);
    const members = page.waitForEvent('download');
    await page.locator('#btn-export-members-csv').click();
    expect((await members).suggestedFilename()).toMatch(/\.csv$/);
    const tpl = page.waitForEvent('download');
    await page.locator('#btn-template-soci').click();
    expect((await tpl).suggestedFilename()).toMatch(/\.xlsx$/);
  });

  test('ripristino da file: un file sbagliato non cambia niente; uno buono subito, con «Annulla»', async ({ page }) => {
    await start(page, 'Importa ed esporta');
    await page.locator('#input-restore-json').setInputFiles({
      name: 'appunti.json',
      mimeType: 'application/json',
      buffer: Buffer.from('{"ciao": 1}'),
    });
    await expect(toast(page, '«appunti.json» non è una copia valida del gestionale')).toBeVisible();

    const copy = JSON.stringify({
      profile: { name: 'ASD Copia', activeYear: 2027, onboardingCompleted: true },
      members: [{ id: 'solo1', childName: 'Unico Socio' }],
      transactions: [],
    });
    await page.locator('#input-restore-json').setInputFiles({
      name: 'copia.json',
      mimeType: 'application/json',
      buffer: Buffer.from(copy),
    });
    const done = toast(page, 'Dati ripristinati dal file «copia.json»');
    await expect(done).toBeVisible();
    await expect.poll(() => driveMembers(page), { timeout: 10_000 }).toBe(1);
    expect(await driveLog(page)).toContain('BACKUP:pre-overwrite');
    await done.getByRole('button', { name: 'Annulla' }).click();
    await expect.poll(() => driveMembers(page), { timeout: 10_000 }).toBe(SEED_MEMBERS);
  });

  test('foglio Google con tutti i dati, copia su Drive e modulo del tesseramento, senza finestre di conferma', async ({
    page,
  }) => {
    page.on('dialog', (d) => {
      throw new Error('finestra inattesa: ' + d.message());
    });
    await start(page, 'Importa ed esporta');
    await page.locator('#btn-google-create-sheet').click();
    await expect(toast(page, 'Foglio Google creato')).toBeVisible();
    expect((await driveLog(page)).some((op: string) => op.startsWith('SHEET:Gestionale_'))).toBe(true);
    await expect(page.locator('#select-sheet-file option')).toHaveCount(1);

    await page.locator('#btn-google-save-backup').click();
    await expect(toast(page, /Copia «Backup_.+\.json» salvata su Drive/)).toBeVisible();

    await page.locator('#btn-google-prepare-form').click();
    await page.getByRole('button', { name: /^Crea il Modulo Google/ }).click();
    await expect(toast(page, 'Modulo Google per il tesseramento 2027 creato')).toBeVisible();
    expect((await driveLog(page)).some((op: string) => op.startsWith('GFORM:Modulo Tesseramento'))).toBe(true);
  });

  test('importa soci da un foglio: link sbagliato e foglio vuoto spiegati; «Annulla» toglie solo i soci importati', async ({
    page,
  }) => {
    await seedSheets(page);
    await start(page, 'Importa ed esporta');
    const link = page.locator('#input-sheet-link');
    await link.fill('https://example.com/non-un-foglio');
    await page.locator('#btn-sheet-import').click();
    await expect(page.getByText('Questo non sembra il link di un foglio Google.')).toBeVisible();
    await expect(link).toBeFocused();

    await page.locator('#select-sheet-file').selectOption({ label: 'Vuoto' });
    await link.fill('');
    await page.locator('#btn-sheet-import').click();
    await expect(
      toast(page, 'Nella scheda «Foglio1» del foglio «Vuoto» non ho trovato righe da importare'),
    ).toBeVisible();

    await link.fill('https://docs.google.com/spreadsheets/d/1IscrizioniWebAbCdEfGhIjKlMn/edit#gid=0');
    await page.locator('#btn-sheet-import').click();
    const done = toast(page, 'Soci importati dal foglio «Iscrizioni web» (Anagrafica_Soci): 2.');
    await expect(done).toBeVisible();
    await expect(link).toHaveValue('');
    await expect.poll(() => driveMembers(page), { timeout: 10_000 }).toBe(SEED_MEMBERS + 2);
    await done.getByRole('button', { name: 'Annulla' }).click();
    await expect.poll(() => driveMembers(page), { timeout: 10_000 }).toBe(SEED_MEMBERS);
    const names = (await drive(page)).members.map((m: any) => m.childName);
    expect(names).not.toContain('Lia Neri');
  });

  test('pagina a 390 px senza scorrimento orizzontale e senza errori di accessibilità', async ({ page }) => {
    await start(page, 'Importa ed esporta');
    await page.setViewportSize(PHONE);
    await expect(page.getByTestId('io-sheet-import')).toBeVisible();
    await expectNoHorizontalScroll(page);
    await expectNoAxeViolations(page, 'main');
  });
});

const searchBox = (p: Page) => p.getByRole('combobox', { name: 'Cerca una funzione' });
const tab = (p: Page, name: string) => p.getByRole('tab', { name, exact: true });
const driveProfile = async (p: Page) => (await drive(p)).profile;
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
const SEED_RECEIPTS =
  "db.profile.receiptConfig = { documentTitleReceipt: 'RICEVUTA', footerText: 'Nota di partenza' };";

test.describe('Ricevute ed email', () => {
  test('modello del documento: si cambia subito; «Annulla» torna a quello di prima', async ({ page }) => {
    await start(page, 'Ricevute ed email');
    await page.locator('#btn-layout-template-minimalist').click();
    await expect(page.locator('#btn-layout-template-minimalist')).toHaveAttribute('aria-pressed', 'true');
    await expect
      .poll(async () => (await driveProfile(page)).receiptConfig?.layoutTemplate, { timeout: 15_000 })
      .toBe('minimalist');
    await toast(page, 'in uso').getByRole('button', { name: 'Annulla' }).click();
    await expect(page.locator('#btn-layout-template-standard')).toHaveAttribute('aria-pressed', 'true');
    await expect
      .poll(async () => (await driveProfile(page)).receiptConfig?.layoutTemplate, { timeout: 15_000 })
      .toBe('standard');
  });

  test('testi: l’anteprima cambia subito, su Drive solo con «Salva le modifiche»; «Annulla» li riporta', async ({
    page,
  }) => {
    await start(page, 'Ricevute ed email', SEED_RECEIPTS);
    const save = page.locator('#btn-receipt-save');
    await expect(save).toBeDisabled();
    await page.locator('#input-receipt-title-receipt').fill('QUIETANZA');
    await expect(page.locator('#receipt-live-pdf-sheet')).toContainText('QUIETANZA');
    await expect(page.getByText('Ci sono modifiche non salvate.')).toBeVisible();
    expect((await driveProfile(page)).receiptConfig.documentTitleReceipt).toBe('RICEVUTA');

    await save.click();
    await expect(save).toBeDisabled();
    await expect
      .poll(async () => (await driveProfile(page)).receiptConfig.documentTitleReceipt, { timeout: 15_000 })
      .toBe('QUIETANZA');
    await toast(page, 'Modifiche salvate.').getByRole('button', { name: 'Annulla' }).click();
    await expect(page.locator('#input-receipt-title-receipt')).toHaveValue('RICEVUTA');
    await expect
      .poll(async () => (await driveProfile(page)).receiptConfig.documentTitleReceipt, { timeout: 15_000 })
      .toBe('RICEVUTA');
  });

  test('due persone sullo stesso account: si salva solo ciò che è cambiato qui, la nota scritta altrove resta', async ({
    page,
  }) => {
    await start(page, 'Ricevute ed email', SEED_RECEIPTS);
    await page.locator('#input-receipt-title-receipt').fill('QUIETANZA');
    await otherDeviceSaves(page, (db) => {
      db.profile.receiptConfig = { ...db.profile.receiptConfig, footerText: 'Nota scritta altrove' };
    });
    await page.locator('#btn-receipt-save').click();
    await expect
      .poll(async () => (await driveProfile(page)).receiptConfig.documentTitleReceipt, { timeout: 15_000 })
      .toBe('QUIETANZA');
    expect((await driveProfile(page)).receiptConfig.footerText).toBe('Nota scritta altrove');
  });

  test('campi: il nome serve; un campo nuovo va in elenco e si salva', async ({ page }) => {
    await start(page, 'Ricevute ed email');
    await tab(page, 'Campi').click();
    await page.locator('#btn-new-field-add').click();
    await expect(page.locator('#input-new-field-label')).toBeFocused();
    await expect(page.getByText('Scrivi il nome del campo.')).toBeVisible();
    await page.locator('#input-new-field-label').fill('Turno');
    await page.locator('#input-new-field-value').fill('Turno {{anno}}');
    await page.locator('#btn-new-field-add').click();
    await expect(toast(page, 'Campo «Turno» aggiunto (da salvare).')).toBeVisible();
    await expect(page.getByTestId('receipt-fields-list')).toContainText('Turno');
    await page.locator('#btn-receipt-save').click();
    await expect
      .poll(
        async () =>
          ((await driveProfile(page)).receiptConfig?.dynamicFields ?? []).some((f: any) => f.label === 'Turno'),
        {
          timeout: 15_000,
        },
      )
      .toBe(true);
  });

  test('timbro e firma: si generano e si tolgono subito, con «Annulla»; la firma si può disegnare', async ({
    page,
  }) => {
    await start(page, 'Ricevute ed email');
    await tab(page, 'Timbro e firma').click();
    await page.locator('#btn-stamp-generate').click();
    await expect(page.getByTestId('stamp-thumb')).toBeVisible();
    await expect.poll(async () => !!(await driveProfile(page)).stampImageDataUrl, { timeout: 15_000 }).toBe(true);
    await page.locator('#btn-stamp-remove').click();
    await expect.poll(async () => !!(await driveProfile(page)).stampImageDataUrl, { timeout: 15_000 }).toBe(false);
    await toast(page, 'Timbro rimosso.').getByRole('button', { name: 'Annulla' }).click();
    await expect(page.getByTestId('stamp-thumb')).toBeVisible();
    await expect.poll(async () => !!(await driveProfile(page)).stampImageDataUrl, { timeout: 15_000 }).toBe(true);

    await page.locator('#btn-signature-draw').click();
    const use = page.locator('#btn-signature-pad-use');
    await expect(use).toBeDisabled();
    const box = (await page.locator('#canvas-signature-pad').boundingBox())!;
    await page.mouse.move(box.x + 20, box.y + 60);
    await page.mouse.down();
    await page.mouse.move(box.x + 120, box.y + 30, { steps: 8 });
    await page.mouse.move(box.x + 220, box.y + 80, { steps: 8 });
    await page.mouse.up();
    await expect(use).toBeEnabled();
    await use.click();
    await expect(toast(page, 'Firma disegnata salvata.')).toBeVisible();
    await expect(page.getByTestId('signature-thumb')).toBeVisible();
    await expect
      .poll(async () => String((await driveProfile(page)).signatureImageDataUrl || '').startsWith('data:image/png'), {
        timeout: 15_000,
      })
      .toBe(true);
  });

  test('email: si sceglie il modello, si cambia l’oggetto e si salva', async ({ page }) => {
    await start(page, 'Ricevute ed email');
    await tab(page, 'Email').click();
    await page.locator('#select-email-template').selectOption('ricevuta_evento');
    await page.locator('#input-email-subject').fill('Ricevuta per {{socio}}');
    await page.locator('#btn-receipt-save').click();
    await expect
      .poll(async () => (await driveProfile(page)).emailTemplates?.ricevuta_evento?.subjectTemplate, {
        timeout: 15_000,
      })
      .toBe('Ricevuta per {{socio}}');
  });

  test('diciture sconto dalla ricerca: si aggiungono e si tolgono subito, con «Annulla»', async ({ page }) => {
    await start(page, 'Oggi');
    await searchBox(page).fill('Diciture sconto');
    await searchBox(page).press('Enter');
    await expect(tab(page, 'Diciture sconto')).toHaveAttribute('aria-selected', 'true');
    await page.locator('#btn-discount-add').click();
    await expect(page.getByText('Scrivi la dicitura.')).toBeVisible();
    await page.locator('#input-discount-label').fill('Sconto fratelli');
    await page.locator('#btn-discount-add').click();
    await expect(page.getByTestId('discount-list')).toContainText('Sconto fratelli');
    await expect
      .poll(async () => (await driveProfile(page)).savedDiscountLabels ?? [], { timeout: 15_000 })
      .toContain('Sconto fratelli');
    await page.getByRole('button', { name: 'Togli «Sconto fratelli»' }).click();
    await expect(page.getByTestId('discount-list')).not.toContainText('Sconto fratelli');
    await toast(page, 'Dicitura «Sconto fratelli» tolta.').getByRole('button', { name: 'Annulla' }).click();
    await expect(page.getByTestId('discount-list')).toContainText('Sconto fratelli');
    await expect
      .poll(async () => (await driveProfile(page)).savedDiscountLabels ?? [], { timeout: 15_000 })
      .toContain('Sconto fratelli');
  });

  test('pagina a 390 px senza scorrimento orizzontale e senza errori di accessibilità', async ({ page }) => {
    await start(page, 'Ricevute ed email');
    await page.setViewportSize(PHONE);
    await expect(page.locator('#btn-layout-template-standard')).toBeVisible();
    await expectNoHorizontalScroll(page);
    await expectNoAxeViolations(page, 'main', [
      '#receipt-live-pdf-sheet',
      '[data-testid="receipt-layout"] [aria-hidden="true"]',
    ]);
    for (const name of ['Campi', 'Timbro e firma', 'Email', 'Diciture sconto']) {
      await tab(page, name).click();
      await expectNoHorizontalScroll(page);
      await expectNoAxeViolations(page, '[role="tabpanel"]');
    }
  });
});
