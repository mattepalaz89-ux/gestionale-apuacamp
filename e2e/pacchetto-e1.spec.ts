// Pacchetto E-1: niente pagina bianca al cambio di sezione, specchietti che portano agli elenchi,
// Drive e backup in ordine, ricevute emesse su carta.
// SE UN TEST FALLISCE: correggi la modifica, non il test.
import { expect, test, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import * as XLSX from 'xlsx';
import { login, openApp, setDriveDb, waitDriveLoaded } from './helpers';

const nav = (p: Page) => p.getByRole('navigation', { name: 'Navigazione principale' });
const drive = (p: Page) => p.evaluate(() => JSON.parse((window as any).__drive.content));
const toast = (p: Page, text: string | RegExp) => p.getByRole('status').filter({ hasText: text });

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

const loadedModules = (page: Page) => page.evaluate(() => performance.getEntriesByType('resource').map((e) => e.name));

test.describe('Cambio di pagina senza pagina bianca', () => {
  test('una pagina che non si scarica: messaggio con «Ricarica la pagina» e il menu resta', async ({ page }) => {
    await page.route('**/src/components/CashFlowView.tsx*', (route) => route.abort());
    await start(page);
    await nav(page)
      .getByRole('button', { name: /^Cassa( \d+)?$/ })
      .click();
    const alert = page.getByTestId('page-error');
    await expect(alert).toBeVisible();
    await expect(alert).toContainText("C'è una versione nuova del gestionale");
    await expect(nav(page)).toBeVisible();

    // Un'altra pagina si apre di nuovo normalmente.
    await openSection(page, 'Soci');
    await expect(alert).toBeHidden();

    // «Ricarica la pagina» ricarica davvero.
    await page.unroute('**/src/components/CashFlowView.tsx*');
    await nav(page)
      .getByRole('button', { name: /^Cassa( \d+)?$/ })
      .click();
    await expect(alert).toBeVisible();
    await Promise.all([
      page.waitForEvent('framenavigated'),
      alert.getByRole('button', { name: 'Ricarica la pagina' }).click(),
    ]);
    await expect(page.getByTestId('page-error')).toHaveCount(0);
  });

  test("dopo l'avvio le pagine sono già scaricate: si aprono anche se il server non le dà più", async ({ page }) => {
    await start(page);
    await expect
      .poll(
        async () =>
          (await loadedModules(page)).filter((n) => /CashFlowView|ReceiptsSection|DriveSection/.test(n)).length,
        {
          timeout: 20_000,
        },
      )
      .toBe(3);
    // Come dopo una versione nuova: i file di prima non ci sono più.
    await page.route('**/src/**', (route) => route.abort());
    await openSection(page, 'Cassa');
    await expect(page.getByTestId('page-error')).toHaveCount(0);
    await openSection(page, 'Drive e backup');
    await expect(page.getByTestId('page-error')).toHaveCount(0);
  });
});

/** Un saldo da incassare (urgente) e una scadenza manuale fra 30 giorni (da controllare). */
async function seedAlerts(page: Page) {
  await setDriveDb(page, (db) => {
    const d = new Date();
    d.setDate(d.getDate() + 3);
    const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    db.events = [
      {
        id: 'ev-a',
        name: 'Uscita al rifugio',
        category: 'rifugio',
        date: iso,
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
        childName: 'Zeno Nuovissimo',
        parentName: 'Ada Nuovissimo',
        confirmed: true,
        depositAmount: 20,
        balanceAmount: 80,
        isDepositPaid: true,
        isBalancePaid: false,
        totalPrice: 100,
        annualCardValid: true,
        extraInsurancePaid: false,
        paymentMethod: 'Bonifico',
      },
    ];
    const later = new Date();
    later.setDate(later.getDate() + 30);
    const laterIso = `${later.getFullYear()}-${String(later.getMonth() + 1).padStart(2, '0')}-${String(later.getDate()).padStart(2, '0')}`;
    db.profile.customDeadlines = [
      {
        id: 'cd-1',
        title: 'Domanda bando',
        description: 'Allegati',
        dueDate: laterIso,
        category: 'altro',
        recurrenceLabel: '',
      },
    ];
    const y = db.profile.activeYear;
    db.transactions = [
      {
        id: 'tx-in',
        date: `${y}-03-01`,
        category: 'Quote',
        income: 50,
        expense: null,
        method: 'Bonifico',
        description: 'Quota Lia',
      },
      {
        id: 'tx-out',
        date: `${y}-03-02`,
        category: 'Materiali',
        income: null,
        expense: 20,
        method: 'Contanti',
        description: 'Corde nuove',
      },
    ];
  });
}

test.describe('Specchietti che portano agli elenchi', () => {
  test('Oggi: urgenti, da controllare e saldi da incassare mostrano i loro avvisi', async ({ page }) => {
    await openApp(page);
    await seedAlerts(page);
    await login(page);
    await waitDriveLoaded(page);
    await openSection(page, 'Oggi');
    const overview = page.getByTestId('today-overview');
    const alertRows = overview.locator('li > button[aria-expanded]');

    await page.locator('#btn-today-show-urgent').click();
    await expect(page.locator('#tab-notif-URGENT')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('#tab-notif-URGENT')).toBeFocused();
    await expect(alertRows.filter({ hasText: 'Zeno Nuovissimo' })).toBeVisible();
    await expect(alertRows.filter({ hasText: 'Domanda bando' })).toHaveCount(0);
    for (const r of await alertRows.all()) await expect(r).toContainText('Urgente');

    await page.locator('#btn-today-show-to-check').click();
    await expect(page.locator('#tab-notif-TO_CHECK')).toHaveAttribute('aria-pressed', 'true');
    await expect(alertRows.filter({ hasText: 'Zeno Nuovissimo' })).toHaveCount(0);
    await expect(alertRows.filter({ hasText: 'Domanda bando' }).first()).toBeVisible();

    await page.locator('#btn-today-show-unpaid').click();
    await expect(page.locator('#tab-notif-pagamenti')).toHaveAttribute('aria-pressed', 'true');
    await expect(alertRows).toHaveCount(1);
    await expect(alertRows.first()).toContainText('Zeno Nuovissimo');
  });

  test('Andamento: «Vedi le entrate» e «Vedi le uscite» aprono la Cassa già filtrata', async ({ page }) => {
    await openApp(page);
    await seedAlerts(page);
    await login(page);
    await waitDriveLoaded(page);
    await openSection(page, 'Andamento');
    await page.locator('#btn-trend-show-income').click();
    await expect(page.getByRole('heading', { level: 1, name: 'Cassa' })).toBeVisible();
    const types = page.getByRole('group', { name: 'Tipo di movimento' });
    await expect(types.getByRole('button', { name: 'Entrate' })).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByText('Quota Lia').first()).toBeVisible();
    await expect(page.getByText('Corde nuove')).toHaveCount(0);

    await openSection(page, 'Andamento');
    await page.locator('#btn-trend-show-expense').click();
    await expect(types.getByRole('button', { name: 'Uscite' })).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByText('Corde nuove').first()).toBeVisible();
    await expect(page.getByText('Quota Lia')).toHaveCount(0);

    // Aprendo la Cassa dal menu, di nuovo tutti i movimenti.
    await openSection(page, 'Andamento');
    await openSection(page, 'Cassa');
    await expect(types.getByRole('button', { name: 'Tutti' })).toHaveAttribute('aria-pressed', 'true');
  });
});

test.describe('Drive e backup in ordine', () => {
  test('in vista solo stato e azioni; cartelle ed elenco dei punti si aprono quando servono', async ({ page }) => {
    await start(page);
    await openSection(page, 'Drive e backup');
    const folders = page.getByRole('button', { name: 'Come sono ordinati i file su Drive' });
    const points = page.getByRole('button', { name: /^Torna a un punto di ripristino/ });
    const local = page.getByRole('button', { name: 'Lavorare su un file del computer' });
    for (const b of [folders, points, local]) await expect(b).toHaveAttribute('aria-expanded', 'false');
    await expect(page.getByTestId('drive-folders')).toBeHidden();
    await expect(page.locator('#btn-backup-connect-local-file')).toBeHidden();

    // Il punto appena creato si legge subito, senza aprire l'elenco.
    await page.locator('#btn-drive-create-point').click();
    await expect(toast(page, 'Punto di ripristino creato su Drive')).toBeVisible();
    await expect(page.getByTestId('drive-latest-point')).toContainText(/Ultimo punto: .+\(Creato a mano\)/);
    await expect(page.getByTestId('restore-points')).toBeHidden();
    await expect(points).toContainText('1 punto su Drive');

    // L'elenco si apre con la spiegazione di cosa fa «Ripristina».
    await points.click();
    await expect(points).toHaveAttribute('aria-expanded', 'true');
    await expect(page.getByTestId('drive-restore-points')).toContainText(
      '«Ripristina» sostituisce tutti i dati del gestionale con quelli del punto scelto',
    );
    await expect(page.getByTestId('restore-points').getByRole('listitem')).toHaveCount(1);

    // «Prepara le cartelle» è in vista finché non sono pronte; dopo, l'elenco delle cartelle si apre da solo.
    await page.locator('#btn-drive-folders').click();
    await expect(toast(page, 'Cartelle pronte su Google Drive')).toBeVisible();
    await expect(folders).toHaveAttribute('aria-expanded', 'true');
    await expect(page.getByTestId('drive-folders').getByRole('link', { name: /^Apri la cartella/ })).toHaveCount(7);
    await folders.click();
    await expect(page.getByTestId('drive-folders')).toBeHidden();
    await expect(page.locator('#link-drive-root')).toBeVisible();
  });
});

const panel = (p: Page, name: string) => p.getByRole('dialog', { name, exact: true });
const searchBox = (p: Page) => p.getByRole('combobox', { name: 'Cerca una funzione' });

async function openPaperPanel(page: Page) {
  await page.getByTestId('receipts-header').getByRole('button', { name: 'Altro' }).click();
  await page.getByRole('menuitem', { name: 'Registra ricevute cartacee' }).click();
  return panel(page, 'Ricevute cartacee');
}

function excelFile(rows: (string | number)[][]) {
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(rows), 'Ricevute');
  const buffer = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }) as Buffer;
  return {
    name: 'blocchetto.xlsx',
    mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    buffer,
  };
}

test.describe('Ricevute emesse su carta', () => {
  async function startWithReceipt(page: Page) {
    await openApp(page);
    await setDriveDb(page, (db: any) => {
      db.profile.receiptNumberFormat = '{n}/{anno}';
      db.receipts = [
        {
          id: 'rc-gia',
          year: 2027,
          progressive: 2,
          number: '2/2027',
          issueDate: '2027-01-10',
          status: 'emessa',
          payerName: 'Già emessa',
          description: 'Quota',
          amount: 10,
          paymentMethod: 'Contanti',
        },
      ];
    });
    await login(page);
    await waitDriveLoaded(page);
    await openSection(page, 'Ricevute');
  }

  test('a numeri: numero già usato fermato; con la Cassa servono importo e data; «Annulla» toglie tutto', async ({
    page,
  }) => {
    await startWithReceipt(page);
    const form = await openPaperPanel(page);
    await expect(form).toContainText('Il prossimo numero libero del 2027 è 3/2027');

    await form.locator('#input-paper-numbers').fill('1-3');
    await form.locator('#btn-paper-receipts-submit').click();
    await expect(form).toContainText('Il numero 2/2027 è già nel registro');
    await expect(form.locator('#input-paper-numbers')).toBeFocused();
    expect((await drive(page)).receipts.length).toBe(1);

    await form.locator('#input-paper-numbers').fill('3-5');
    await form.locator('#input-paper-payer').fill('Famiglia Neri');
    await form.locator('#input-paper-amount').fill('20');
    await form.locator('#input-paper-add-to-cash').check();
    await form.locator('#btn-paper-receipts-submit').click();
    await expect(form).toContainText("Per registrare l'entrata in Cassa servono importo e data");
    await expect(form.locator('#input-paper-date')).toBeFocused();
    await form.locator('#input-paper-date').fill('2027-02-01');
    await form.locator('#btn-paper-receipts-submit').click();

    const done = toast(page, '3 ricevute registrate (3/2027, 4/2027, 5/2027) e 3 entrate in Cassa');
    await expect(done).toBeVisible();
    await expect(page.getByText('Prossimo numero (2027): 6/2027')).toBeVisible();
    await expect
      .poll(async () => (await drive(page)).receipts.filter((r: any) => r.paper).length, { timeout: 15_000 })
      .toBe(3);
    const db = await drive(page);
    const paper = db.receipts.filter((r: any) => r.paper);
    expect(paper.map((r: any) => [r.number, r.payerName, r.amount, r.issueDate])).toEqual([
      ['3/2027', 'Famiglia Neri', 20, '2027-02-01'],
      ['4/2027', 'Famiglia Neri', 20, '2027-02-01'],
      ['5/2027', 'Famiglia Neri', 20, '2027-02-01'],
    ]);
    const linked = db.transactions.filter((t: any) => paper.some((r: any) => r.id === t.receiptId));
    expect(linked.map((t: any) => [t.income, t.date, t.description])).toEqual([
      [20, '2027-02-01', 'Ricevuta N° 3/2027 – Famiglia Neri'],
      [20, '2027-02-01', 'Ricevuta N° 4/2027 – Famiglia Neri'],
      [20, '2027-02-01', 'Ricevuta N° 5/2027 – Famiglia Neri'],
    ]);

    await done.getByRole('button', { name: 'Annulla' }).click();
    await expect.poll(async () => (await drive(page)).receipts.length, { timeout: 15_000 }).toBe(1);
    expect((await drive(page)).transactions.some((t: any) => paper.some((r: any) => r.id === t.receiptId))).toBe(false);
  });

  test('da Excel: righe pronte e righe con problemi; poi «Completa i dati» dalla riga', async ({ page }) => {
    await startWithReceipt(page);
    await searchBox(page).fill('ricevute cartacee');
    await searchBox(page).press('Enter');
    const form = panel(page, 'Ricevute cartacee');
    await form.getByRole('radio', { name: 'Carico un Excel' }).check();
    await form.locator('#input-paper-excel').setInputFiles(
      excelFile([
        ['Numero', 'Data', 'Ricevuto da', 'Codice fiscale', 'Causale', 'Importo', 'Metodo'],
        [7, '15/05/2027', 'Lia Verdi', '', 'Quota corso', 30, 'Bonifico'],
        [2, '', '', '', '', '', ''],
        [8, '', '', '', '', '', ''],
      ]),
    );
    const summary = form.getByTestId('paper-excel-summary');
    await expect(summary).toContainText('2 ricevute pronte da registrare');
    await expect(summary).toContainText('1 riga con problemi');
    await expect(summary).toContainText('Riga 3: numero già nel registro');
    await form.locator('#btn-paper-receipts-submit').click();
    await expect(toast(page, '2 ricevute registrate (7/2027, 8/2027)')).toBeVisible();

    const registry = page.getByTestId('receipts-registry');
    await expect(registry).toContainText('Su carta');
    await registry.getByRole('button', { name: 'Completa i dati della ricevuta 8/2027' }).click();
    const edit = panel(page, 'Completa i dati della ricevuta 8/2027');
    await edit.locator('#input-paper-edit-payer').fill('Ugo Blu');
    await edit.locator('#input-paper-edit-amount').fill('15,50');
    await edit.locator('#btn-paper-edit-submit').click();
    await expect(toast(page, 'Dati della ricevuta 8/2027 salvati')).toBeVisible();
    await expect
      .poll(
        async () => {
          const r = (await drive(page)).receipts.find((x: any) => x.number === '8/2027');
          return r && [r.payerName, r.amount, r.paper];
        },
        { timeout: 15_000 },
      )
      .toEqual(['Ugo Blu', 15.5, true]);
    const first = (await drive(page)).receipts.find((x: any) => x.number === '7/2027');
    expect([first.issueDate, first.payerName, first.description, first.amount, first.paymentMethod]).toEqual([
      '2027-05-15',
      'Lia Verdi',
      'Quota corso',
      30,
      'Bonifico',
    ]);
  });

  test('pannello a 390 px senza errori di accessibilità', async ({ page }) => {
    await startWithReceipt(page);
    await page.setViewportSize({ width: 390, height: 844 });
    const form = await openPaperPanel(page);
    await expect(form.locator('#input-paper-numbers')).toBeVisible();
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth),
    ).toBeLessThanOrEqual(0);
    const results = await new AxeBuilder({ page })
      .include('dialog[open]')
      .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
      .analyze();
    expect(results.violations.map((v) => v.id)).toEqual([]);
  });
});
