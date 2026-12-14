// Redesign tappa 2b-6a — pagina Tessere e rinnovi: testata, numeri, filtri, elenco (tabella su computer, lista sul
// telefono), "Assegna numero" / "Modifica tessera", "Rinnova" e "Nuova tessera" nei pannelli laterali; unica vista
// dei rinnovi (da Soci si arriva qui con "Da rinnovare") (finto Google Drive).
// SE UN TEST FALLISCE: un filtro, un numero o un salvataggio delle tessere non funziona più come prima.
// Correggi la modifica, non il test.
import { expect, test, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { login, openApp, setDriveDb, waitDriveLoaded } from './helpers';

const PHONE = { width: 390, height: 844 };

const nav = (p: Page) => p.getByRole('navigation', { name: 'Navigazione principale' });
const pageTitle = (p: Page, title: string) => p.getByRole('heading', { level: 1, name: title, exact: true });
const header = (p: Page) => p.getByTestId('cards-header');
const summary = (p: Page) => p.getByTestId('cards-summary');
const list = (p: Page) => p.getByTestId('cards-registry');
const panel = (p: Page, name: string) => p.getByRole('dialog', { name, exact: true });
const toast = (p: Page, text: string | RegExp) => p.getByRole('status').filter({ hasText: text });
const driveMember = (p: Page, id: string) =>
  p.evaluate((mid) => JSON.parse((window as any).__drive.content).members.find((m: any) => m.id === mid), id);
const driveMembers = (p: Page) => p.evaluate(() => JSON.parse((window as any).__drive.content).members as any[]);
const driveTransactions = (p: Page) =>
  p.evaluate(() => JSON.parse((window as any).__drive.content).transactions as any[]);

/** Anna da pagare, Carlo scaduto e iscritto a un'uscita (solo per nome), Dario senza numero: 3 da rinnovare su 250. */
async function seed(page: Page) {
  await openApp(page);
  await setDriveDb(page, (db) => {
    db.members[0] = { ...db.members[0], childName: 'Anna Rossi', parentName: 'Paola Rossi', isPaid: false };
    db.members[3] = {
      ...db.members[3],
      childName: 'Carlo Scaduto',
      membershipCardNumber: '25X3',
      expiryDate: '31/12/2025',
    };
    db.members[4] = { ...db.members[4], childName: 'Dario Nuovo', membershipCardNumber: 'In attesa' };
    db.events = [
      {
        id: 'ev-a',
        name: 'Uscita al rifugio',
        category: 'rifugio',
        date: '2027-05-10',
        location: 'Rifugio',
        memberPrice: 100,
        nonMemberPrice: 110,
        status: 'aperto',
      },
    ];
    db.bookings = [
      {
        id: 'bk-1',
        eventId: 'ev-a',
        eventName: 'Uscita al rifugio',
        childName: 'Carlo Scaduto',
        parentName: 'Mario',
        confirmed: true,
        depositAmount: 0,
        balanceAmount: 0,
        isDepositPaid: false,
        isBalancePaid: false,
        totalPrice: 100,
        annualCardValid: false,
        extraInsurancePaid: false,
        paymentMethod: 'Bonifico',
      },
    ];
  });
  await login(page);
  await waitDriveLoaded(page);
}

async function startOnCards(page: Page) {
  await seed(page);
  await nav(page)
    .getByRole('button', { name: /^Tessere e rinnovi/ })
    .click();
  await expect(pageTitle(page, 'Tessere e rinnovi')).toBeVisible();
  await expect(list(page)).toBeVisible();
}

async function expectNoAxeViolations(page: Page, selector: string) {
  const results = await new AxeBuilder({ page })
    .include(selector)
    .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
    .analyze();
  expect(results.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)).toEqual([]);
}

test.describe('Tessere e rinnovi (computer)', () => {
  test('testata, numeri e menu "Altro"; "Vai all\'anagrafica dei soci" porta a Soci', async ({ page }) => {
    await startOnCards(page);
    await expect(header(page).locator('#btn-cards-new-card')).toHaveText('Nuova tessera');
    await expect(summary(page)).toContainText('Attive e in regola247 su 250');
    await expect(summary(page)).toContainText('Iscritti alle attività da rinnovare1');
    await expect(summary(page)).toContainText("Non attivi quest'anno2");
    await header(page).getByRole('button', { name: 'Altro' }).click();
    await expect(page.getByRole('menuitem', { name: 'Modello della tessera digitale' })).toBeVisible();
    await page.getByRole('menuitem', { name: "Vai all'anagrafica dei soci" }).click();
    await expect(pageTitle(page, 'Soci')).toBeVisible();
  });

  test('da Soci "Rinnovi (3)" arriva qui con "Da rinnovare"; filtri, ricerca e "Togli i filtri"', async ({ page }) => {
    await seed(page);
    await nav(page)
      .getByRole('button', { name: /^Soci \d+$/ })
      .click();
    await page.locator('#btn-members-open-renewals').click();
    await expect(pageTitle(page, 'Tessere e rinnovi')).toBeVisible();
    await expect(page.locator('#select-cards-status')).toHaveValue('toRenew');
    const rows = list(page).locator('tbody tr');
    await expect(rows).toHaveCount(3);
    await expect(list(page)).toContainText('Anna Rossi');
    await expect(list(page)).toContainText('Da pagare');
    await expect(list(page)).toContainText('Carlo Scaduto');
    await expect(list(page)).toContainText('Iscritto a 1 attività');
    await expect(list(page)).toContainText('Senza tessera');

    await page.locator('#select-cards-status').selectOption('enrolledToRenew');
    await expect(rows).toHaveCount(1);
    await page.locator('#select-cards-status').selectOption('all');
    await page.locator('#input-cards-search').fill('25x3');
    await expect(rows).toHaveCount(1);
    await page.getByRole('button', { name: 'Togli i filtri' }).first().click();
    await expect(list(page)).toContainText('50 di 250');
  });

  test('"Assegna numero" salva numero e incasso su Drive, con la causale di prima', async ({ page }) => {
    await startOnCards(page);
    await page.locator('#input-cards-search').fill('Dario');
    await page.locator('#btn-card-assign-m4').click();
    const edit = panel(page, 'Modifica la tessera di Dario Nuovo');
    await expect(edit).toBeVisible();
    await edit.getByLabel('Numero di tessera').fill('27X4');
    await edit.getByLabel("Registra l'incasso in cassa").check();
    await edit.getByLabel('Quota tessera (€)').fill('20');
    await edit.getByRole('button', { name: 'Salva la tessera' }).click();
    await expect(edit).toBeHidden();
    await expect(toast(page, 'Tessera di Dario Nuovo aggiornata')).toBeVisible();
    await expect
      .poll(async () => (await driveMember(page, 'm4')).membershipCardNumber, { timeout: 15_000 })
      .toBe('27X4');
    await expect
      .poll(async () => (await driveTransactions(page)).find((t) => t.memberId === 'm4'), { timeout: 15_000 })
      .toMatchObject({
        category: 'Tessere',
        income: 20,
        description: expect.stringMatching(/^Quota Tessera .* - Dario Nuovo$/),
      });
  });

  test('"Rinnova" apre il pannello di Soci e salva tessera, storico e movimento', async ({ page }) => {
    await startOnCards(page);
    await page.locator('#input-cards-search').fill('Carlo');
    await page.locator('#btn-card-renew-m3').click();
    const renew = panel(page, 'Rinnova la tessera di Carlo Scaduto');
    await expect(renew).toBeVisible();
    await renew.getByLabel('Nuovo numero di tessera').fill('27X3');
    await renew.getByLabel('Quota tessera (€)').fill('25');
    await renew.getByRole('button', { name: 'Rinnova tessera', exact: true }).click();
    await expect(toast(page, /Tessera di Carlo Scaduto rinnovata fino al/)).toBeVisible();
    await expect
      .poll(async () => (await driveMember(page, 'm3')).membershipCardNumber, { timeout: 15_000 })
      .toBe('27X3');
    expect((await driveMember(page, 'm3')).cardHistory[0]).toMatchObject({ cardNumber: '25X3' });
    await expect
      .poll(async () => (await driveTransactions(page)).find((t) => t.memberId === 'm3'), { timeout: 15_000 })
      .toMatchObject({ category: 'Tessere', income: 25 });
  });

  test('"Nuova tessera" apre "Nuovo socio" e il socio entra in anagrafica', async ({ page }) => {
    await startOnCards(page);
    await page.locator('#btn-cards-new-card').click();
    const form = panel(page, 'Nuovo socio');
    await expect(form).toBeVisible();
    await form.getByLabel(/^Nome e cognome\s*\(/).fill('Elena Nuova');
    await form.getByRole('button', { name: 'Aggiungi socio' }).click();
    await expect(form).toBeHidden();
    await expect
      .poll(async () => (await driveMembers(page)).some((m) => m.childName === 'Elena Nuova'), { timeout: 15_000 })
      .toBe(true);
    await expect(summary(page)).toContainText('su 251');
  });

  test('ricerca delle funzioni: "rinnova tessera" porta a Tessere con "Da rinnovare"', async ({ page }) => {
    await seed(page);
    await page.getByRole('combobox', { name: 'Cerca una funzione' }).fill('rinnova tessera');
    await page.getByRole('option', { name: 'Rinnova tessera Tessere e rinnovi' }).click();
    await expect(pageTitle(page, 'Tessere e rinnovi')).toBeVisible();
    await expect(page.locator('#select-cards-status')).toHaveValue('toRenew');
  });

  test('accessibilità della pagina e del pannello (axe)', async ({ page }) => {
    await startOnCards(page);
    await expectNoAxeViolations(page, 'main');
    await page.locator('#btn-card-edit-m3').click();
    await expect(panel(page, 'Modifica la tessera di Carlo Scaduto')).toBeVisible();
    await expectNoAxeViolations(page, 'dialog[open]');
  });
});

test.describe('Tessere e rinnovi (telefono)', () => {
  test('lista senza tabella, "Filtri", pannello a tutto schermo; nessuno scorrimento orizzontale; axe', async ({
    page,
  }) => {
    await startOnCards(page);
    await page.setViewportSize(PHONE);
    await expect(list(page).locator('table')).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Filtri' })).toBeVisible();
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
    await expectNoAxeViolations(page, 'main');
    await page.locator('#input-cards-search').fill('Carlo');
    await page.getByRole('button', { name: 'Altre azioni per Carlo Scaduto' }).click();
    await page.getByRole('menuitem', { name: 'Modifica tessera' }).click();
    const edit = panel(page, 'Modifica la tessera di Carlo Scaduto');
    await expect(edit).toBeVisible();
    expect((await edit.boundingBox())?.width).toBe(PHONE.width);
    expect(await edit.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0);
  });
});
