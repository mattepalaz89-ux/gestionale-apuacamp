// Redesign tappa 2b-3 — pagina Andamento: schede, mese per mese, categorie, soci, collaboratori, ricevute,
// ultimi movimenti, "Esporta contabilità" (finto Google Drive).
// SE UN TEST FALLISCE: un conto, un collegamento o l'esportazione della pagina Andamento non funziona più come prima.
// Correggi la modifica, non il test.
import { expect, test, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { login, openApp, setDriveDb, waitDriveLoaded } from './helpers';

const PHONE = { width: 390, height: 844 };

const overview = (p: Page) => p.getByTestId('trend-overview');
const block = (p: Page, title: string | RegExp) =>
  overview(p).locator('section, div.rounded-card').filter({ has: p.getByRole('heading', { name: title }) }).first();
const pageTitle = (p: Page, title: string) => p.getByRole('heading', { level: 1, name: title, exact: true });

/** Dati di prova: date in due formati, un collaboratore vicino alla soglia, ricevute, una tessera da saldare. */
async function startOnTrend(page: Page) {
  await openApp(page);
  await setDriveDb(page, (db) => {
    db.initialFund = 1000;
    db.initialFundBank = 600;
    db.initialFundCash = 400;
    const tx = (id: string, date: string, category: string, method: string, income: number | null, expense: number | null, description: string, extra = {}) => ({
      id, date, category, method, income, expense, description, ...extra,
    });
    db.transactions = [
      tx('t1', '2027-03-05', 'Evento', 'Bonifico', 120, null, 'Quota uscita di marzo'),
      tx('t2', '10/03/2027', 'Marketing', 'Contanti', null, 40, 'Volantini'),
      tx('t3', '2027-04-02', 'Staff', 'Bonifico', null, 600, 'Compenso Anna Bianchi', { staffId: 'st-1' }),
      tx('t4', '2027-04-20', 'Tessere', 'Pagam Online', 300, null, 'Tessere di aprile'),
    ];
    db.staff = [{ id: 'st-1', name: 'Anna Bianchi', role: 'Istruttrice', otherAssociationsCompensation: 3500 }];
    const receipt = (id: string, progressive: number, amount: number, status: string) => ({
      id, year: 2027, progressive, number: `${progressive}/2027`, issueDate: '2027-03-05', status,
      payerName: 'Genitore Prova', description: 'Quota', amount, paymentMethod: 'Bonifico',
    });
    db.receipts = [receipt('r1', 1, 100, 'emessa'), receipt('r2', 2, 50, 'emessa'), receipt('r3', 3, 70, 'annullata')];
    db.members[0].isPaid = false;
    // Patch C-1: una tessera è «da saldare» solo se il socio partecipa a un evento non concluso.
    db.events = [
      { id: 'ev-t', name: 'Uscita', category: 'rifugio', date: '2099-05-01', location: 'Rifugio', memberPrice: 100, nonMemberPrice: 120, status: 'aperto' },
    ];
    db.bookings = [
      {
        id: 'bk-t', eventId: 'ev-t', eventName: 'Uscita', memberId: db.members[0].id, childName: db.members[0].childName, parentName: 'Genitore',
        confirmed: true, depositAmount: 0, balanceAmount: 0, isDepositPaid: true, isBalancePaid: true, totalPrice: 100,
        annualCardValid: false, extraInsurancePaid: false, paymentMethod: 'Bonifico',
      },
    ];
  });
  await login(page);
  await waitDriveLoaded(page);
  await expect(pageTitle(page, 'Andamento')).toBeVisible();
  await expect(overview(page)).toBeVisible();
}

async function expectNoAxeViolations(page: Page, selector: string) {
  const results = await new AxeBuilder({ page })
    .include(selector)
    .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
    .analyze();
  expect(results.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)).toEqual([]);
}

test.describe('Andamento (computer)', () => {
  test('schede: saldo con i conti, entrate, uscite con la differenza, da incassare', async ({ page }) => {
    await startOnTrend(page);
    const summary = page.getByRole('region', { name: 'Riepilogo dei conti' });
    await expect(summary).toContainText('Saldo attuale');
    await expect(summary).toContainText('780,00 €');
    await expect(summary).toContainText(/Entrate 2027\s*420,00\s€\s*2 movimenti/);
    await expect(summary).toContainText(/Uscite 2027\s*640,00\s€\s*Differenza −220,00\s€/);
    await expect(summary).toContainText(/Da incassare\s*0,00\s€\s*0 saldi di eventi · 1 tessera da saldare/);
  });

  test('mese per mese con date ISO e all\'italiana; per categoria Uscite e Entrate', async ({ page }) => {
    await startOnTrend(page);
    const months = block(page, 'Mese per mese');
    await expect(months.getByRole('listitem')).toHaveCount(12);
    await expect(months.getByRole('listitem', { name: 'Marzo: entrate 120,00 €, uscite 40,00 €' })).toBeVisible();
    await expect(months.getByRole('listitem', { name: 'Aprile: entrate 300,00 €, uscite 600,00 €' })).toBeVisible();
    await expect(months.getByRole('listitem', { name: 'Maggio: entrate 0,00 €, uscite 0,00 €' })).toBeVisible();

    const categories = block(page, 'Per categoria');
    await expect(categories.getByRole('button', { name: 'Uscite' })).toHaveAttribute('aria-pressed', 'true');
    await expect(categories).toContainText(/600,00\s€\s94%/);
    await expect(categories).toContainText(/Marketing\s*40,00\s€\s6%/);
    await categories.getByRole('button', { name: 'Entrate' }).click();
    await expect(categories.getByRole('button', { name: 'Entrate' })).toHaveAttribute('aria-pressed', 'true');
    await expect(categories).toContainText(/300,00\s€\s71%/);
    await expect(categories).toContainText(/Evento\s*120,00\s€\s29%/);
  });

  test('soci, collaboratori vicini alla soglia, ricevute e ultimi movimenti', async ({ page }) => {
    await startOnTrend(page);
    await expect(block(page, 'Soci e tessere')).toContainText('250 soci');
    await expect(block(page, 'Collaboratori e soglie')).toContainText(/Anna Bianchi\s*4100,00\s€\s*Vicino a 5000,00\s€/);
    await expect(block(page, 'Ricevute 2027')).toContainText('2 ricevute emesse · 150,00 €');
    await expect(block(page, 'Ricevute 2027')).toContainText('1 annullata');
    const recent = block(page, 'Ultimi movimenti').getByRole('listitem');
    await expect(recent).toHaveCount(4);
    await expect(recent.first()).toContainText(/Tessere di aprile\s*20\/04\/2027 · .* · Pagamento online\s*\+300,00\s€/);
    await expect(recent.nth(1)).toContainText('Compenso Anna Bianchi');
  });

  test('i pulsanti portano a Cassa, Oggi, Tessere, Soci, Staff e registro ricevute', async ({ page }) => {
    await startOnTrend(page);
    const go = async (button: string, title: string) => {
      await overview(page).getByRole('button', { name: button, exact: true }).click();
      await expect(pageTitle(page, title)).toBeVisible();
      await page.getByRole('navigation', { name: 'Navigazione principale' }).getByRole('button', { name: /^Andamento/ }).click();
      await expect(overview(page)).toBeVisible();
    };
    await go('Apri la Cassa', 'Cassa');
    await go("Vedi cosa c'è da fare", 'Oggi');
    await go('Apri Tessere', 'Tessere e rinnovi');
    await go('Apri Soci', 'Soci');
    await go('Apri Staff e compensi', 'Staff e compensi');
    await go('Tutti i movimenti', 'Cassa');
    await overview(page).getByRole('button', { name: 'Apri il registro', exact: true }).click();
    await expect(pageTitle(page, 'Ricevute')).toBeVisible();
  });

  test('"Esporta contabilità" scarica il file Excel, anche dalla ricerca "bilancio"', async ({ page }) => {
    await startOnTrend(page);
    let download = page.waitForEvent('download');
    await page.locator('#btn-trend-export-excel').click();
    expect((await download).suggestedFilename()).toMatch(/\.xlsx$/);
    const status = page.getByRole('status').filter({ hasText: /File Excel della contabilità 2027 scaricato/ });
    await expect(status).toBeVisible();

    // Dalla ricerca, partendo da un'altra pagina: si torna in Andamento e il file si scarica una volta.
    await page.getByRole('navigation', { name: 'Navigazione principale' }).getByRole('button', { name: /^Cassa/ }).click();
    await expect(pageTitle(page, 'Cassa')).toBeVisible();
    let count = 0;
    page.on('download', () => (count += 1));
    download = page.waitForEvent('download');
    await page.getByRole('combobox', { name: 'Cerca una funzione' }).fill('bilancio');
    await page.getByRole('option', { name: 'Esporta contabilità Andamento' }).click();
    expect((await download).suggestedFilename()).toMatch(/\.xlsx$/);
    await expect(pageTitle(page, 'Andamento')).toBeVisible();
    await page.waitForTimeout(500);
    expect(count).toBe(1);
  });

  test('anno vuoto: avviso con il modello Excel dei soci', async ({ page }) => {
    await openApp(page);
    await setDriveDb(page, (db) => {
      db.members = [];
      db.transactions = [];
    });
    await login(page);
    await expect(page.locator('#drive-loading-overlay')).toBeHidden({ timeout: 15_000 });
    const notice = overview(page).getByText("Anno 2027 pronto: importa l'elenco dei soci o registra i primi movimenti.");
    await expect(notice).toBeVisible();
    const download = page.waitForEvent('download');
    await overview(page).getByRole('button', { name: 'Scarica il modello Excel dei soci' }).click();
    expect((await download).suggestedFilename()).toMatch(/\.xlsx$/);
    await expect(block(page, 'Mese per mese')).toContainText('Nessun movimento nel 2027');
    await expect(block(page, 'Collaboratori e soglie')).toContainText('Nessun collaboratore registrato');
  });

  test('accessibilità della pagina (axe)', async ({ page }) => {
    await startOnTrend(page);
    await expectNoAxeViolations(page, '[data-testid="trend-overview"]');
  });
});

test.describe('Andamento (telefono)', () => {
  test('schede in colonna e nessuno scorrimento orizzontale', async ({ page }) => {
    await startOnTrend(page);
    await page.setViewportSize(PHONE);
    await expect(overview(page)).toBeVisible();
    const tiles = page.getByRole('region', { name: 'Riepilogo dei conti' }).getByRole('heading', { level: 2 });
    const first = await tiles.nth(0).boundingBox();
    const second = await tiles.nth(1).boundingBox();
    expect(first && second && Math.abs(first.x - second.x) < 2 && second.y > first.y).toBeTruthy();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow).toBeLessThanOrEqual(0);
    await expectNoAxeViolations(page, '[data-testid="trend-overview"]');
  });
});
