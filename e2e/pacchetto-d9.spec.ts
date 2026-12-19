// Pacchetto D-9: tema scuro (segue l'impostazione del sistema) e verifica finale di tutte le pagine.
// SE UN TEST FALLISCE: una pagina non si legge bene in uno dei due temi. Correggi la modifica, non il test.
import { expect, test, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { driveLog, login, openApp, openFirstMemberReceipt, setDriveDb, waitDriveLoaded } from './helpers';

const PHONE = { width: 390, height: 844 };
const nav = (p: Page) => p.getByRole('navigation', { name: 'Navigazione principale' });
const drive = (p: Page) => p.evaluate(() => JSON.parse((window as any).__drive.content));
const driveState = (p: Page) => p.evaluate(() => (window as any).__drive);
const toast = (p: Page, text: string | RegExp) => p.getByRole('status').filter({ hasText: text });
const noBrowserDialogs = (p: Page) =>
  p.on('dialog', (d) => {
    throw new Error('finestra del browser inattesa: ' + d.message());
  });

const SECTIONS = [
  'Oggi',
  'Andamento',
  'Soci',
  'Tessere e rinnovi',
  'Staff e compensi',
  'Eventi e iscrizioni',
  'Gadget e ordini',
  'Cassa',
  'Ricevute',
  'Buoni regalo',
  'Scadenze',
  'Assemblee e cariche',
  'Bandi',
  'Dati associazione',
  'Ricevute ed email',
  'Drive e backup',
  'Anno e archivio',
  'Importa ed esporta',
  'Azzera gestionale',
];

async function start(page: Page) {
  await openApp(page);
  await login(page);
  await waitDriveLoaded(page);
}

async function openSection(page: Page, name: string) {
  await nav(page)
    .getByRole('button', { name: new RegExp(`^${name}( \\d+)?$`) })
    .click();
  await expect(page.getByRole('heading', { level: 1, name })).toBeVisible();
}

async function axeViolations(page: Page, selector: string): Promise<string[]> {
  const results = await new AxeBuilder({ page })
    .include(selector)
    .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
    .analyze();
  return results.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`);
}

/** Luminanza relativa di un colore CSS `rgb(...)`/`rgba(...)`. */
const luminanceOf = (page: Page, css: string) =>
  page.evaluate((color) => {
    const [r, g, b] = (color.match(/[\d.]+/g) || []).slice(0, 3).map((n) => Number(n) / 255);
    const lin = (c: number) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
    return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
  }, css);

const bodyBackground = (page: Page) => page.evaluate(() => getComputedStyle(document.body).backgroundColor);

test.describe('Tema scuro', () => {
  test.use({ colorScheme: 'dark' });

  // Tre gruppi di pagine, così le prove girano in parallelo.
  for (const [group, names] of [
    ['prime', SECTIONS.slice(0, 6)],
    ['centrali', SECTIONS.slice(6, 12)],
    ['ultime', SECTIONS.slice(12)],
  ] as const) {
    test(`pagine ${group}: sfondo scuro e nessun errore di accessibilità (contrasto compreso)`, async ({ page }) => {
      test.setTimeout(180_000);
      await start(page);
      expect(await luminanceOf(page, await bodyBackground(page))).toBeLessThan(0.02);
      const problems: string[] = [];
      for (const name of names) {
        await openSection(page, name);
        for (const v of await axeViolations(page, 'main')) problems.push(`${name} → ${v}`);
      }
      expect(problems).toEqual([]);
    });
  }

  test('menu, ricerca e pannello «?» senza errori; lo sfondo dietro le finestre è scuro', async ({ page }) => {
    await start(page);
    expect(await axeViolations(page, 'nav')).toEqual([]);

    await openSection(page, 'Soci');
    await page.locator('#btn-members-new-member').click();
    const panel = page.locator('dialog[open]');
    await expect(panel).toBeVisible();
    expect(await axeViolations(page, 'dialog[open]')).toEqual([]);
    const backdrop = await panel.evaluate((d) => getComputedStyle(d, '::backdrop').backgroundColor);
    expect(await luminanceOf(page, backdrop)).toBeLessThan(0.02);
  });

  test('la ricevuta resta un foglio bianco con il testo scuro', async ({ page }) => {
    await start(page);
    await openFirstMemberReceipt(page);
    const sheet = page.locator('#printable-receipt');
    await expect(sheet).toBeVisible();
    const colors = await sheet.evaluate((el) => ({
      bg: getComputedStyle(el).backgroundColor,
      fg: getComputedStyle(el).color,
    }));
    const bg = await luminanceOf(page, colors.bg);
    const fg = await luminanceOf(page, colors.fg);
    expect(bg).toBeGreaterThan(0.9);
    expect((bg + 0.05) / (fg + 0.05)).toBeGreaterThanOrEqual(4.5);
  });

  test('telefono: niente scorrimento orizzontale, pagina iniziale senza errori', async ({ page }) => {
    await start(page);
    await page.setViewportSize(PHONE);
    await expect(page.getByRole('heading', { level: 1, name: 'Andamento' })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(PHONE.width);
    expect(await axeViolations(page, 'main')).toEqual([]);
  });

  test('la stampa resta chiara anche con il computer in tema scuro', async ({ page }) => {
    await start(page);
    await page.emulateMedia({ media: 'print', colorScheme: 'dark' });
    const surface = await page.evaluate(() =>
      getComputedStyle(document.documentElement).getPropertyValue('--app-surface').trim(),
    );
    expect(surface).toBe('#ffffff');
    expect(await luminanceOf(page, await bodyBackground(page))).toBeGreaterThan(0.9);
  });
});

test.describe('Tema chiaro', () => {
  test.use({ colorScheme: 'light' });

  test('resta quello di prima', async ({ page }) => {
    await start(page);
    const vars = await page.evaluate(() => {
      const s = getComputedStyle(document.documentElement);
      return { canvas: s.getPropertyValue('--app-canvas').trim(), primary: s.getPropertyValue('--app-primary').trim() };
    });
    expect(vars).toEqual({ canvas: '#f8fafc', primary: '#047857' });
    expect(await luminanceOf(page, await bodyBackground(page))).toBeGreaterThan(0.9);
  });
});

test.describe('Niente più finestre del browser', () => {
  test("Eventi: foglio su Drive senza conferma; risposte del modulo con l'id chiesto in una finestra dell'app", async ({
    page,
  }) => {
    noBrowserDialogs(page);
    await openApp(page);
    await setDriveDb(page, (db: any) => {
      db.events = [
        {
          id: 'ev-n',
          name: 'Campo Nuovo',
          category: 'rifugio',
          date: '2099-07-01',
          endDate: '2099-07-05',
          location: 'Rifugio',
          memberPrice: 100,
          nonMemberPrice: 120,
          status: 'aperto',
        },
      ];
      db.bookings = [];
    });
    await page.evaluate(() => {
      (window as any).__forms = {
        'form-n': [{ _responseId: 'r1', 'Nome e cognome bimbo': 'Lia Bianchi', 'Email genitore': 'p@example.org' }],
      };
    });
    await login(page);
    await waitDriveLoaded(page);
    await openSection(page, 'Eventi e iscrizioni');
    const header = page.getByTestId('events-header');

    await header.getByRole('button', { name: 'Altro' }).click();
    await page.getByRole('menuitem', { name: 'Salva foglio su Drive' }).click();
    await expect.poll(async () => (await driveLog(page)).filter((l) => l.op.startsWith('SHEET:')).length).toBe(1);

    await header.getByRole('button', { name: 'Altro' }).click();
    await page.getByRole('menuitem', { name: 'Sincronizza risposte del modulo' }).click();
    const dialog = page.getByRole('dialog', { name: 'Risposte del Modulo Google per «Campo Nuovo»' });
    await expect(dialog).toBeVisible();
    expect(await axeViolations(page, 'dialog[open]')).toEqual([]);
    await dialog.getByRole('button', { name: 'Importa le risposte' }).click();
    await expect(dialog.getByText("Scrivi l'indirizzo o l'id del modulo")).toBeVisible();
    await dialog.getByRole('button', { name: 'Annulla' }).click();
    await expect(dialog).toBeHidden();
    expect((await drive(page)).events[0].googleFormId).toBeUndefined();

    await header.getByRole('button', { name: 'Altro' }).click();
    await page.getByRole('menuitem', { name: 'Sincronizza risposte del modulo' }).click();
    await dialog.getByLabel(/Indirizzo o id del Modulo Google/).fill('https://docs.google.com/forms/d/form-n/edit');
    await dialog.getByRole('button', { name: 'Importa le risposte' }).click();
    await expect(dialog).toBeHidden();
    await expect(page.getByText(/Sincronizzazione Google Form completata: 1 nuove iscrizioni/)).toBeVisible();
    await expect.poll(async () => (await drive(page)).events[0].googleFormId, { timeout: 15_000 }).toBe('form-n');
  });

  test('Soci: «Crea il Modulo Google» crea modulo e foglio senza conferma', async ({ page }) => {
    noBrowserDialogs(page);
    await start(page);
    await openSection(page, 'Soci');
    await page.getByTestId('members-header').getByRole('button', { name: 'Altro' }).click();
    await page.getByRole('menuitem', { name: 'Modulo Google soci…' }).click();
    await page.getByRole('button', { name: 'Personalizza e crea il modulo' }).click();
    const questions = page.getByRole('dialog', { name: 'Domande del Modulo Google' });
    await questions.getByRole('button', { name: /^Crea il Modulo Google/ }).click();
    await expect.poll(async () => ((await driveState(page)).createdForms || []).length, { timeout: 15_000 }).toBe(1);
  });

  test("Chiudi l'anno con la copia non riuscita: la finestra dell'app chiede se andare avanti", async ({ page }) => {
    noBrowserDialogs(page);
    await start(page);
    await openSection(page, 'Anno e archivio');
    await page.evaluate(() => ((window as any).__backupFail = true));
    const close = async () => {
      await page.getByRole('combobox', { name: 'Cerca una funzione' }).first().fill("Chiudi l'anno");
      await page.getByRole('combobox', { name: 'Cerca una funzione' }).first().press('Enter');
      const form = page.getByRole('dialog', { name: "Chiudi l'anno 2027", exact: true });
      await form.locator('#input-archive-target-year').fill('2028');
      await form.locator('#btn-archive-fiscal-year').click();
    };
    const failed = page.getByRole('dialog', { name: 'La copia di sicurezza non è riuscita' });

    await close();
    await expect(failed).toBeVisible({ timeout: 15_000 });
    await expect(failed).toContainText("«Chiudi l'anno»");
    await failed.getByRole('button', { name: 'Annulla' }).click();
    await expect(failed).toBeHidden();
    await expect(page.getByTestId('year-current')).toContainText('Anno 2027 in corso');
    expect((await drive(page)).profile.activeYear).toBe(2027);

    await page.keyboard.press('Escape');
    await close();
    await failed.getByRole('button', { name: 'Procedi senza copia' }).click();
    await expect.poll(async () => (await drive(page)).profile.activeYear, { timeout: 15_000 }).toBe(2028);
  });
});
