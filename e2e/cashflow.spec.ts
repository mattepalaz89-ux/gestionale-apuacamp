// Redesign tappa 2b-2a — Cassa: incasso rapido (spec §7.4 flusso 4) e testata con il menu "Altro" (finto Google Drive).
// Redesign tappa 2b-2b — avvisi, saldi e "Fondo iniziale e conti".
// Redesign tappa 2b-2c — movimenti: filtri, tabella e lista, selezione, modifica, elimina con Annulla.
// Redesign tappa 2b-2d — spese ricorrenti e finestra dei duplicati.
// SE UN TEST FALLISCE: un incasso o il fondo iniziale potrebbero non essere salvati, essere salvati sbagliati o in
// silenzio, oppure un comando della Cassa non si trova più. Correggi la modifica, non il test.
import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { login, openApp, receiptDownloadButton, setDriveDb, waitDriveLoaded } from './helpers';

const PHONE = { width: 390, height: 844 };
const LONG_NAME = 'Campo estivo in tenda sulle Alpi Apuane con escursioni, laboratori e notte in rifugio 2027';

interface DriveTx {
  id: string;
  date: string;
  category: string;
  method: string;
  income: number | null;
  expense: number | null;
  description: string;
  accountId?: string;
  relatedEventId?: string;
}

const driveTxs = (p: Page): Promise<DriveTx[]> =>
  p.evaluate(() => JSON.parse((window as any).__drive.content).transactions || []);
const driveTx = async (p: Page, description: string) => (await driveTxs(p)).find((t) => t.description === description);
const header = (p: Page) => p.getByTestId('cash-header');
const panel = (p: Page, title: 'Registra incasso' | 'Registra spesa' = 'Registra incasso') =>
  p.getByRole('dialog', { name: title });
const toastWith = (p: Page, text: string | RegExp) => p.getByRole('status').filter({ hasText: text });
const amountField = (p: Page) => p.locator('#input-cashflow-new-amount');

function todayIso(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** Apre l'app (eventi e profilo a scelta) e va in Cassa. */
async function startOnCash(page: Page, { eventName = 'Uscita al rifugio', paypalSource = '' } = {}) {
  await openApp(page);
  await setDriveDb(
    page,
    new Function(
      'db',
      `db.events = [${JSON.stringify({
        id: 'ev-1', name: eventName, category: 'rifugio', date: '2027-05-15', location: 'Rifugio',
        memberPrice: 100, nonMemberPrice: 120, status: 'aperto',
      })}];
      ${paypalSource ? `db.profile = { ...db.profile, paypalExpenseSourceAccount: ${JSON.stringify(paypalSource)} };` : ''}`,
    ) as (db: any) => void,
  );
  await login(page);
  await waitDriveLoaded(page);
  await page.getByRole('button', { name: 'Cassa', exact: true }).first().click();
  await expect(header(page)).toBeVisible();
}

async function registerIncome(page: Page, amount: string, description: string) {
  await header(page).getByRole('button', { name: 'Registra incasso' }).click();
  await amountField(page).fill(amount);
  await panel(page).getByLabel('Causale').fill(description);
  await panel(page).getByRole('button', { name: 'Registra incasso' }).click();
  await expect(panel(page)).toBeHidden();
}

async function expectNoAxeViolations(page: Page, selector: string) {
  const results = await new AxeBuilder({ page })
    .include(selector)
    .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
    .analyze();
  expect(results.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)).toEqual([]);
}

test.describe('Incasso rapido (telefono)', () => {
  test('"+ Incasso" con "20,5": movimento di oggi su Drive e conferma "Incasso di 20,50 € registrato"', async ({ page }) => {
    await startOnCash(page);
    // Si entra da computer (il pulsante di accesso sta nella barra laterale), poi si passa a 390 px.
    await page.setViewportSize(PHONE);
    await page.getByRole('navigation').getByRole('button', { name: 'Incasso', exact: true }).click();
    await expect(panel(page)).toBeVisible();
    await expect(page.getByRole('button', { name: 'Altri dettagli' })).toHaveAttribute('aria-expanded', 'false');
    await amountField(page).fill('20,5');
    await panel(page).getByLabel('Causale').fill('Quota rifugio Anna Rossi');
    await panel(page).getByRole('button', { name: 'Registra incasso' }).click();

    await expect(toastWith(page, /Incasso di 20,50\s€ registrato/)).toBeVisible();
    await expect.poll(() => driveTx(page, 'Quota rifugio Anna Rossi'), { timeout: 15_000 }).toMatchObject({
      income: 20.5,
      expense: null,
      date: todayIso(),
      category: 'Evento',
      method: 'Bonifico',
    });
  });

  test('pannello con dettagli aperti, causale e nome evento lunghi: niente scorrimento orizzontale', async ({ page }) => {
    await startOnCash(page, { eventName: LONG_NAME });
    await page.setViewportSize(PHONE);
    await header(page).getByRole('button', { name: 'Registra incasso' }).click();
    await panel(page).getByLabel('Causale').fill('Quota '.repeat(40));
    await page.getByRole('button', { name: 'Altri dettagli' }).click();
    await page.locator('#select-cashflow-new-event').selectOption('ev-1');
    const overflow = await page.evaluate(() => {
      const dialog = document.querySelector('dialog[open]') as HTMLElement;
      const scroller = dialog.querySelector('.overflow-y-auto') as HTMLElement;
      return {
        page: document.documentElement.scrollWidth - document.documentElement.clientWidth,
        panel: scroller.scrollWidth - scroller.clientWidth,
      };
    });
    expect(overflow).toEqual({ page: 0, panel: 0 });
  });

  test('il menu "Altro" della testata sta nello schermo', async ({ page }) => {
    await startOnCash(page);
    await page.setViewportSize(PHONE);
    await header(page).getByRole('button', { name: 'Altro' }).click();
    const box = await page.getByRole('menu').boundingBox();
    expect(box).not.toBeNull();
    expect(box!.x).toBeGreaterThanOrEqual(0);
    expect(box!.x + box!.width).toBeLessThanOrEqual(PHONE.width);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(PHONE.width);
  });
});

test.describe('Incasso rapido (computer)', () => {
  test('due incassi, Annulla del secondo: su Drive resta solo il primo', async ({ page }) => {
    await startOnCash(page);
    await registerIncome(page, '10', 'Primo incasso di prova');
    await expect.poll(() => driveTx(page, 'Primo incasso di prova'), { timeout: 15_000 }).toBeTruthy();
    await registerIncome(page, '20', 'Secondo incasso di prova');
    await expect.poll(() => driveTx(page, 'Secondo incasso di prova'), { timeout: 15_000 }).toBeTruthy();

    await toastWith(page, /Incasso di 20,00\s€ registrato/).getByRole('button', { name: 'Annulla' }).click();
    await expect.poll(() => driveTx(page, 'Secondo incasso di prova'), { timeout: 15_000 }).toBeUndefined();
    expect(await driveTx(page, 'Primo incasso di prova')).toMatchObject({ income: 10 });
  });

  test('"Emetti ricevuta" dal messaggio apre la finestra delle ricevute con quel movimento', async ({ page }) => {
    await startOnCash(page);
    await registerIncome(page, '35', 'Quota uscita Bruno Verdi');
    await toastWith(page, /Incasso di 35,00\s€ registrato/).getByRole('button', { name: 'Emetti ricevuta' }).click();
    await expect(receiptDownloadButton(page)).toBeVisible();
    await expect(page.getByText('Quota uscita Bruno Verdi', { exact: true }).first()).toBeVisible();
  });

  test('importo "abc" e causale vuota: errori sotto i campi, focus sull\'importo, niente su Drive', async ({ page }) => {
    await startOnCash(page);
    const before = (await driveTxs(page)).length;
    await header(page).getByRole('button', { name: 'Registra incasso' }).click();
    await amountField(page).fill('abc');
    await panel(page).getByRole('button', { name: 'Registra incasso' }).click();
    await expect(panel(page).getByText('Scrivi un importo maggiore di zero, es. 20,50')).toBeVisible();
    await expect(panel(page).getByText('Scrivi la causale')).toBeVisible();
    await expect(amountField(page)).toBeFocused();
    await page.waitForTimeout(500);
    expect((await driveTxs(page)).length).toBe(before);
  });

  test('data cancellata: "Altri dettagli" mostra l\'errore e il focus va sulla data', async ({ page }) => {
    await startOnCash(page);
    await header(page).getByRole('button', { name: 'Registra incasso' }).click();
    await amountField(page).fill('15');
    await panel(page).getByLabel('Causale').fill('Senza data');
    await page.getByRole('button', { name: 'Altri dettagli' }).click();
    await panel(page).getByLabel('Data').fill('');
    await page.getByRole('button', { name: 'Altri dettagli' }).click();
    await panel(page).getByRole('button', { name: 'Registra incasso' }).click();
    await expect(panel(page).getByText('Scegli una data valida')).toBeVisible();
    await expect(panel(page).getByLabel('Data')).toBeFocused();
  });

  test('altra data ed evento da "Altri dettagli": il movimento li conserva', async ({ page }) => {
    await startOnCash(page);
    await header(page).getByRole('button', { name: 'Registra incasso' }).click();
    await amountField(page).fill('70');
    await panel(page).getByLabel('Causale').fill('Caparra rifugio Carla');
    await page.getByRole('button', { name: 'Altri dettagli' }).click();
    await panel(page).getByLabel('Data').fill('2027-01-10');
    await page.locator('#select-cashflow-new-event').selectOption('ev-1');
    await panel(page).getByRole('button', { name: 'Registra incasso' }).click();
    await expect.poll(() => driveTx(page, 'Caparra rifugio Carla'), { timeout: 15_000 }).toMatchObject({
      date: '2027-01-10',
      relatedEventId: 'ev-1',
      income: 70,
    });
  });

  test('"Registra spesa" con PayPal: uscita dal conto scelto nel profilo, nessun "Emetti ricevuta"', async ({ page }) => {
    await startOnCash(page, { paypalSource: 'cassa' });
    await header(page).getByRole('button', { name: 'Registra spesa' }).click();
    const expense = panel(page, 'Registra spesa');
    await expect(expense.getByRole('button', { name: 'Uscita' })).toHaveAttribute('aria-pressed', 'true');
    await amountField(page).fill('12');
    await expense.getByLabel('Canale').selectOption('Paypal');
    await expense.getByLabel('Causale').fill('Dominio del sito');
    await expense.getByRole('button', { name: 'Registra spesa' }).click();
    await expect(toastWith(page, /Spesa di 12,00\s€ registrata/)).toBeVisible();
    await expect(toastWith(page, /Spesa di 12,00/).getByRole('button', { name: 'Emetti ricevuta' })).toHaveCount(0);
    await expect.poll(() => driveTx(page, 'Dominio del sito'), { timeout: 15_000 }).toMatchObject({
      expense: 12,
      income: null,
      method: 'Paypal',
      accountId: 'cassa',
    });
  });

  test('ricerca "spesa": si apre il pannello come spesa', async ({ page }) => {
    await startOnCash(page);
    await page.getByRole('combobox', { name: 'Cerca una funzione' }).fill('registra spesa');
    await page.getByRole('option', { name: /Registra spesa/ }).first().click();
    await expect(panel(page, 'Registra spesa')).toBeVisible();
    await expect(panel(page, 'Registra spesa').getByRole('button', { name: 'Uscita' })).toHaveAttribute('aria-pressed', 'true');
  });

  test('con la scheda in sola lettura il movimento non si registra e il pannello resta aperto', async ({ context }) => {
    const first = await context.newPage();
    await startOnCash(first);
    await header(first).getByRole('button', { name: 'Registra incasso' }).click();
    await amountField(first).fill('40');
    await panel(first).getByLabel('Causale').fill('Incasso in sola lettura');
    const second = await context.newPage();
    await second.goto('/');
    await second.locator('#other-tab-overlay').getByRole('button', { name: 'Usa questa scheda' }).click();
    await expect(first.locator('#other-tab-overlay')).toBeVisible({ timeout: 10_000 });

    // Si chiama il pulsante direttamente, per provare che è l'app a rifiutare.
    await panel(first).getByRole('button', { name: 'Registra incasso' }).dispatchEvent('click');
    await expect(first.getByText('Modifica NON salvata')).toBeVisible();
    await first.waitForTimeout(500);
    expect(await first.getByText(/Incasso di 40,00/).count()).toBe(0);
    await expect(amountField(first)).toHaveValue('40');
    expect(await driveTx(first, 'Incasso in sola lettura')).toBeUndefined();
  });
});

test.describe('Testata della Cassa (computer)', () => {
  test('"Altro" ha tutti i comandi del vecchio cassetto; "Controlla duplicati" apre la finestra', async ({ page }) => {
    await startOnCash(page);
    await expect(page.locator('#btn-cashflow-toggle-import-drawer')).toHaveCount(0);
    await header(page).getByRole('button', { name: 'Altro' }).click();
    const menu = page.getByRole('menu');
    for (const name of [
      'Esporta contabilità Excel',
      'Importa movimenti da Excel',
      'Importa e sostituisci i movimenti',
      'Scarica modello vuoto',
      /Google Sheets/,
      /Registro ricevute/,
      /Archivia anno/,
    ]) {
      await expect(menu.getByRole('menuitem', { name })).toBeVisible();
    }
    await page.locator('#btn-cashflow-open-duplicates-modal').click();
    await expect(page.locator('#duplicate-modal-title')).toBeVisible();
  });

  test('"Azzera cassa" chiede conferma: Annulla non tocca niente, la conferma azzera', async ({ page }) => {
    await startOnCash(page);
    await registerIncome(page, '5', 'Da azzerare');
    await expect.poll(async () => (await driveTxs(page)).length, { timeout: 15_000 }).toBeGreaterThan(0);
    const before = (await driveTxs(page)).length;

    await header(page).getByRole('button', { name: 'Altro' }).click();
    await page.getByRole('menuitem', { name: /Azzera cassa/ }).click();
    const confirm = page.getByRole('dialog', { name: /Azzerare la cassa del/ });
    await expect(confirm.getByRole('button', { name: 'Annulla' })).toBeFocused();
    await confirm.getByRole('button', { name: 'Annulla' }).click();
    await page.waitForTimeout(500);
    expect((await driveTxs(page)).length).toBe(before);

    await header(page).getByRole('button', { name: 'Altro' }).click();
    await page.getByRole('menuitem', { name: /Azzera cassa/ }).click();
    await confirm.getByRole('button', { name: 'Azzera cassa' }).click();
    await expect.poll(async () => (await driveTxs(page)).length, { timeout: 15_000 }).toBe(0);
  });

  test('accessibilità di testata e pannello (axe)', async ({ page }) => {
    await startOnCash(page);
    await expectNoAxeViolations(page, '[data-testid="cash-header"]');
    await header(page).getByRole('button', { name: 'Registra incasso' }).click();
    await page.getByRole('button', { name: 'Altri dettagli' }).click();
    await expectNoAxeViolations(page, 'dialog[open]');
  });
});

// ---------------------------------------------------------------------------------------------
// Redesign tappa 2b-2b — avvisi (CAS-11, 12, 13), saldi (CAS-14), "Fondo iniziale e conti" (CAS-15).

interface DriveFunds {
  initialFund: number;
  initialFundBank: number;
  initialFundCash: number;
  initialFundPaypal?: number;
  customPaymentAccounts?: { id: string; name: string; initialBalance: number }[];
  initialFundMismatchNotice?: unknown;
}

const driveFunds = (p: Page): Promise<DriveFunds> =>
  p.evaluate(() => {
    const db = JSON.parse((window as any).__drive.content);
    return {
      initialFund: db.initialFund,
      initialFundBank: db.initialFundBank,
      initialFundCash: db.initialFundCash,
      initialFundPaypal: db.profile.initialFundPaypal,
      customPaymentAccounts: db.profile.customPaymentAccounts,
      initialFundMismatchNotice: db.profile.initialFundMismatchNotice,
    };
  });
const fundPanel = (p: Page) => p.getByRole('dialog', { name: /Fondo iniziale e conti/ });
const summary = (p: Page) => p.getByRole('region', { name: 'Saldi' });

/** Cassa con fondo banca 1000 € e contanti 100 €; `extra` modifica ancora il db. */
async function startWithFunds(page: Page, extra = '') {
  await openApp(page);
  await setDriveDb(
    page,
    new Function(
      'db',
      `db.initialFund = 1100; db.initialFundBank = 1000; db.initialFundCash = 100;
       db.profile = { ...db.profile, activeYear: 2027, initialFundPaypal: 0, customPaymentAccounts: [] };
       ${extra}`,
    ) as (db: any) => void,
  );
  await login(page);
  await waitDriveLoaded(page);
  await page.getByRole('button', { name: 'Cassa', exact: true }).first().click();
  await expect(header(page)).toBeVisible();
}

async function saveNewFunds(page: Page) {
  await page.locator('#btn-cashflow-open-funds').click();
  await fundPanel(page).getByLabel('Banca (€)').fill('1.250,50');
  await fundPanel(page).getByLabel('PayPal (€)').fill('12,5');
  await fundPanel(page).getByRole('button', { name: 'Aggiungi un conto' }).click();
  await expect(fundPanel(page).getByLabel('Nome del conto')).toBeFocused();
  await page.keyboard.type('Carta prepagata');
  await fundPanel(page).getByLabel('Fondo iniziale (€)').fill('30');
  await expect(fundPanel(page)).toContainText(/Fondo iniziale totale: 1393,00/);
  await fundPanel(page).getByRole('button', { name: 'Salva fondo e conti' }).click();
  await expect(fundPanel(page)).toBeHidden();
}

const SAVED = { initialFund: 1393, initialFundBank: 1250.5, initialFundCash: 100, initialFundPaypal: 12.5 };

test.describe('Saldi e fondo iniziale (computer)', () => {
  test('banca "1.250,50", PayPal e un conto nuovo: tutto su Drive, saldi aggiornati, messaggio con Annulla', async ({ page }) => {
    await startWithFunds(page);
    await expect(summary(page)).toContainText(/Saldo attuale\s*1100,00/);
    await saveNewFunds(page);
    await expect(toastWith(page, 'Fondo iniziale e conti salvati')).toBeVisible();
    await expect.poll(async () => (await driveFunds(page)).initialFundBank, { timeout: 15_000 }).toBe(1250.5);
    const funds = await driveFunds(page);
    expect(funds).toMatchObject(SAVED);
    expect(funds.customPaymentAccounts).toEqual([expect.objectContaining({ name: 'Carta prepagata', initialBalance: 30 })]);
    await expect(summary(page)).toContainText(/Saldo attuale\s*1393,00/);
    await expect(summary(page)).toContainText(/Carta prepagata\s*30,00/);

    // "Annulla" del messaggio rimette i valori di prima.
    await toastWith(page, 'Fondo iniziale e conti salvati').getByRole('button', { name: 'Annulla' }).click();
    await expect.poll(async () => (await driveFunds(page)).initialFundBank, { timeout: 15_000 }).toBe(1000);
    expect(await driveFunds(page)).toMatchObject({ initialFund: 1100, initialFundPaypal: 0, customPaymentAccounts: [] });
  });

  test('"Annulla" dell\'intestazione rimette insieme banca, PayPal e conti', async ({ page }) => {
    await startWithFunds(page);
    await saveNewFunds(page);
    await expect.poll(async () => (await driveFunds(page)).initialFundPaypal, { timeout: 15_000 }).toBe(12.5);
    await page.locator('#btn-header-undo').click();
    await expect.poll(async () => (await driveFunds(page)).initialFundBank, { timeout: 15_000 }).toBe(1000);
    expect(await driveFunds(page)).toMatchObject({ initialFund: 1100, initialFundPaypal: 0, customPaymentAccounts: [] });
  });

  test('importo "abc" e conto senza nome: errori sotto i campi, focus sul primo, niente salvato', async ({ page }) => {
    await startWithFunds(page);
    await page.locator('#btn-cashflow-open-funds').click();
    await fundPanel(page).getByLabel('Contanti (€)').fill('abc');
    await fundPanel(page).getByRole('button', { name: 'Aggiungi un conto' }).click();
    await fundPanel(page).getByRole('button', { name: 'Salva fondo e conti' }).click();
    await expect(fundPanel(page).getByLabel('Contanti (€)')).toBeFocused();
    await expect(fundPanel(page)).toContainText('Scrivi un importo, per esempio 1.250,50');
    await expect(fundPanel(page)).toContainText('Scrivi il nome del conto');
    await page.waitForTimeout(500);
    expect((await driveFunds(page)).initialFundCash).toBe(100);
  });

  test('saldi finali dell\'anno prima e "Metti a zero": cambiano i campi, si salva con "Salva"', async ({ page }) => {
    await startWithFunds(
      page,
      `db.archivedYears = [{ id: 'arch-2026', year: 2026, archivedAt: '2027-01-05',
        summary: { initialFund: 0, totalIncome: 0, totalExpense: 0, netBalance: 0, finalTotalBalance: 1530,
          finalBankBalance: 1200, finalCashBalance: 300, finalPaypalBalance: 30, membersCount: 0, eventsCount: 0, bookingsCount: 0 },
        transactions: [], events: [], bookings: [], gadgetOrders: [], membersSnapshot: [] }];`,
    );
    await page.locator('#btn-cashflow-open-funds').click();
    await fundPanel(page).getByRole('button', { name: 'Metti a zero banca, PayPal e contanti' }).click();
    await expect(fundPanel(page).getByLabel('Banca (€)')).toHaveValue('0');
    await page.locator('#btn-use-previous-year-closing').click();
    await expect(fundPanel(page).getByLabel('PayPal (€)')).toHaveValue('30');
    await page.waitForTimeout(300);
    expect((await driveFunds(page)).initialFundBank).toBe(1000);
    await fundPanel(page).getByRole('button', { name: 'Salva fondo e conti' }).click();
    await expect.poll(async () => (await driveFunds(page)).initialFund, { timeout: 15_000 }).toBe(1530);
    expect(await driveFunds(page)).toMatchObject({ initialFundBank: 1200, initialFundCash: 300, initialFundPaypal: 30 });
  });

  test('togliere un conto con movimenti avvisa che passano alla banca', async ({ page }) => {
    await startWithFunds(
      page,
      `db.profile.customPaymentAccounts = [{ id: 'acc-1', name: 'Satispay', initialBalance: 0 }];
       db.transactions = [{ id: 'tx-s', date: '2027-02-01', category: 'Evento', method: 'Bonifico', accountId: 'acc-1',
         income: 15, expense: null, description: 'Quota via Satispay' }];`,
    );
    await expect(summary(page)).toContainText(/Satispay\s*15,00/);
    await page.locator('#btn-cashflow-open-funds').click();
    await fundPanel(page).getByRole('button', { name: 'Togli Satispay' }).click();
    await expect(fundPanel(page)).toContainText('I movimenti di Satispay passeranno nel saldo della banca.');
  });

  test('avviso "fondo riallineato": "Ho capito" lo toglie anche su Drive', async ({ page }) => {
    await startWithFunds(page, `db.profile.initialFundMismatchNotice = { oldInitialFund: 1000, realignedInitialFund: 1100 };`);
    const notice = page.getByText(/riallineato alla somma dei conti: da 1000,00\s€ a 1100,00\s€/);
    await expect(notice).toBeVisible();
    await page.getByRole('button', { name: 'Ho capito' }).click();
    await expect(notice).toBeHidden();
    await expect.poll(async () => (await driveFunds(page)).initialFundMismatchNotice ?? null, { timeout: 15_000 }).toBeNull();
  });

  test('avviso duplicati nella pagina insieme alla finestra; chiudendo la finestra sono controllati e l\'avviso sparisce', async ({ page }) => {
    const nine = new Date(Date.now() - 9 * 86_400_000);
    const old = `${nine.getFullYear()}-${String(nine.getMonth() + 1).padStart(2, '0')}-${String(nine.getDate()).padStart(2, '0')}`;
    await startWithFunds(
      page,
      `db.profile.activeYear = ${new Date().getFullYear()};
       db.transactions = [{ id: 'tx-old', date: '${old}', category: 'Evento', income: 130, expense: null, method: 'Bonifico',
         description: 'Caparra Rifugio Mario Rossi' }];`,
    );
    await registerIncome(page, '130', 'Saldo Rifugio Rossi Mario');
    await expect(page.locator('#duplicate-modal-title')).toBeVisible();
    const notice = page.locator('#cashflow-duplicate-alert-banner');
    await expect(notice).toContainText('1 possibile movimento doppio');
    await expect(notice).toContainText(/Mario/);
    await expect(notice.getByRole('button', { name: 'Controlla duplicati' })).toHaveCount(1);
    // Come oggi: chiudere la finestra segna i doppi come controllati.
    await duplicatesWindow(page).getByRole('button', { name: 'Chiudi', exact: true }).click();
    await expect(notice).toHaveCount(0);
  });

  test('esito dell\'esportazione con "Chiudi il messaggio"', async ({ page }) => {
    await startWithFunds(page);
    await header(page).getByRole('button', { name: 'Altro' }).click();
    const download = page.waitForEvent('download');
    await page.getByRole('menuitem', { name: 'Esporta contabilità Excel' }).click();
    await download;
    const status = page.getByRole('status').filter({ hasText: /File Excel della contabilità 2027 scaricato/ });
    await expect(status).toBeVisible();
    await status.getByRole('button', { name: 'Chiudi il messaggio' }).click();
    await expect(status).toBeHidden();
  });

  test('ricerca "fondo iniziale" e menu "Altro" aprono il pannello', async ({ page }) => {
    await startWithFunds(page);
    await page.getByRole('combobox', { name: 'Cerca una funzione' }).fill('fondo iniziale');
    await page.getByRole('option', { name: /Fondo iniziale e conti/ }).first().click();
    await expect(fundPanel(page)).toBeVisible();
    await fundPanel(page).getByRole('button', { name: 'Annulla' }).click();
    await header(page).getByRole('button', { name: 'Altro' }).click();
    await page.getByRole('menuitem', { name: 'Fondo iniziale e conti' }).click();
    await expect(fundPanel(page)).toBeVisible();
  });

  test('con la scheda in sola lettura il fondo non si salva e il pannello resta aperto', async ({ context }) => {
    const first = await context.newPage();
    await startWithFunds(first);
    await first.locator('#btn-cashflow-open-funds').click();
    await fundPanel(first).getByLabel('Banca (€)').fill('5000');
    const second = await context.newPage();
    await second.goto('/');
    await second.locator('#other-tab-overlay').getByRole('button', { name: 'Usa questa scheda' }).click();
    await expect(first.locator('#other-tab-overlay')).toBeVisible({ timeout: 10_000 });

    await fundPanel(first).getByRole('button', { name: 'Salva fondo e conti' }).dispatchEvent('click');
    await expect(first.getByText('Modifica NON salvata')).toBeVisible();
    await first.waitForTimeout(500);
    expect(await first.getByText('Fondo iniziale e conti salvati').count()).toBe(0);
    await expect(fundPanel(first).getByLabel('Banca (€)')).toHaveValue('5000');
    expect((await driveFunds(first)).initialFundBank).toBe(1000);
  });

  test('accessibilità di saldi, avvisi e pannello (axe)', async ({ page }) => {
    await startWithFunds(page, `db.profile.initialFundMismatchNotice = { oldInitialFund: 1000, realignedInitialFund: 1100 };`);
    await expectNoAxeViolations(page, 'section[aria-label="Saldi"]');
    await expectNoAxeViolations(page, '[data-testid="cash-notices"]');
    await page.locator('#btn-cashflow-open-funds').click();
    await fundPanel(page).getByRole('button', { name: 'Aggiungi un conto' }).click();
    await expectNoAxeViolations(page, 'dialog[open]');
  });
});

test.describe('Saldi e fondo iniziale (telefono)', () => {
  test('saldi e pannello a 390 px con un nome di conto lunghissimo: niente scorrimento orizzontale', async ({ page }) => {
    await startWithFunds(
      page,
      `db.profile.customPaymentAccounts = [{ id: 'acc-1', name: ${JSON.stringify(LONG_NAME)}, initialBalance: 12345.67 }];`,
    );
    await page.setViewportSize(PHONE);
    await expect(summary(page)).toBeVisible();
    const noHorizontalScroll = () =>
      page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth);
    expect(await noHorizontalScroll()).toBe(true);
    await page.locator('#btn-cashflow-open-funds').click();
    await expect(fundPanel(page)).toBeVisible();
    expect(
      await fundPanel(page).evaluate((d) => {
        const body = d.querySelector('form')!;
        return body.scrollWidth <= body.clientWidth;
      }),
    ).toBe(true);
  });
});

// ---------------------------------------------------------------------------------------------
// Redesign tappa 2b-2c — movimenti (CAS-16, 17, 19…26): filtri, tabella/lista, selezione, modifica, elimina.

interface DriveReceipt {
  id: string;
  transactionId?: string;
}
interface DriveLedgerTx extends DriveTx {
  relatedMemberName?: string;
  invoiceArchivedUrl?: string;
}

const driveLedger = (p: Page): Promise<{ transactions: DriveLedgerTx[]; receipts: DriveReceipt[] }> =>
  p.evaluate(() => {
    const db = JSON.parse((window as any).__drive.content);
    return { transactions: db.transactions || [], receipts: db.receipts || [] };
  });
const ledger = (p: Page) => p.getByRole('region', { name: 'Movimenti' });
const ledgerRows = (p: Page) => ledger(p).locator('tbody tr');
const editPanel = (p: Page) => p.getByRole('dialog', { name: 'Modifica movimento' });
const rowMenu = (p: Page, description: string) =>
  ledger(p).getByRole('button', { name: `Altre azioni per ${description}` });

const LEDGER_TXS = [
  { id: 'tx-a', date: '2027-05-15', category: 'Evento', income: 120, expense: null, method: 'Bonifico',
    description: 'Quota rifugio Anna', relatedMemberName: 'Anna Rossi' },
  { id: 'tx-b', date: '2027-04-02', category: 'Staff', income: null, expense: 80, method: 'Contanti',
    description: 'Compenso guida' },
  { id: 'tx-c', date: '2027-06-20', category: 'Tessere', income: 15, expense: null, method: 'Paypal',
    accountId: 'paypal', description: 'Tessera Bruno' },
  { id: 'tx-d', date: '2027-01-10', category: 'Marketing', income: null, expense: 40.5, method: 'POS',
    description: 'Volantini' },
];
const LEDGER_RECEIPT = {
  id: 'rc-1', year: 2027, progressive: 1, number: '1/2027', issueDate: '2027-05-15', status: 'emessa',
  payerName: 'Anna Rossi', description: 'Quota rifugio', amount: 120, paymentMethod: 'Bonifico', transactionId: 'tx-a',
};

/** Cassa 2027 con quattro movimenti, una ricevuta collegata a "Quota rifugio Anna" e un evento. */
async function startOnLedger(page: Page) {
  await openApp(page);
  await setDriveDb(
    page,
    new Function(
      'db',
      `db.profile = { ...db.profile, activeYear: 2027 };
       db.transactions = ${JSON.stringify(LEDGER_TXS)};
       db.receipts = [${JSON.stringify(LEDGER_RECEIPT)}];
       db.events = [${JSON.stringify({
         id: 'ev-1', name: 'Uscita al rifugio', category: 'rifugio', date: '2027-05-15', location: 'Rifugio',
         memberPrice: 100, nonMemberPrice: 120, status: 'aperto',
       })}];`,
    ) as (db: any) => void,
  );
  await login(page);
  await waitDriveLoaded(page);
  await page.getByRole('button', { name: 'Cassa', exact: true }).first().click();
  await expect(ledger(page)).toBeVisible();
}

/** Nessuna finestra del browser ("Sei sicuro?") deve comparire. */
function failOnBrowserDialogs(page: Page) {
  page.on('dialog', (d) => {
    throw new Error(`Finestra del browser inattesa: ${d.message()}`);
  });
}

test.describe('Movimenti (computer)', () => {
  test('ricerca, filtri, "Togli i filtri", ordinamento e CSV dei mostrati', async ({ page }) => {
    await startOnLedger(page);
    await expect(ledgerRows(page)).toHaveCount(4);
    await expect(ledger(page)).toContainText('4 di 4');
    // Dal più recente, con date leggibili.
    await expect(ledgerRows(page).first()).toContainText('20/06/2027');

    await ledger(page).getByRole('searchbox', { name: 'Cerca nei movimenti' }).fill('anna');
    await expect(ledgerRows(page)).toHaveCount(1);
    await expect(ledger(page)).toContainText('1 di 4');
    const download = page.waitForEvent('download');
    await header(page).getByRole('button', { name: 'Altro' }).click();
    await page.getByRole('menuitem', { name: 'Esporta i movimenti mostrati (CSV)' }).click();
    const csv = readFileSync((await (await download).path())!, 'utf8');
    expect(csv).toContain('Quota rifugio Anna');
    expect(csv).not.toContain('Volantini');

    await ledger(page).getByRole('button', { name: 'Togli i filtri' }).first().click();
    await expect(ledgerRows(page)).toHaveCount(4);

    await ledger(page).getByRole('button', { name: 'Uscite', exact: true }).click();
    await expect(ledgerRows(page)).toHaveCount(2);
    await ledger(page).getByLabel('Categoria').selectOption('Staff');
    await expect(ledgerRows(page)).toHaveCount(1);
    await expect(ledgerRows(page).first()).toContainText('Compenso guida');
    await ledger(page).getByRole('button', { name: 'Togli i filtri' }).first().click();

    await ledger(page).getByRole('button', { name: 'Causale', exact: true }).click();
    await expect(ledger(page).locator('th[aria-sort="ascending"]')).toContainText('Causale');
    await expect(ledgerRows(page).first()).toContainText('Compenso guida');
    await page.locator('#select-cashflow-sort').selectOption('amount:desc');
    await expect(ledgerRows(page).first()).toContainText('Quota rifugio Anna');
  });

  test('"Modifica" con gli id di oggi: si salva, il nome della persona resta, Annulla rimette com\'era', async ({ page }) => {
    await startOnLedger(page);
    await ledger(page).getByRole('button', { name: 'Modifica Quota rifugio Anna' }).click();
    await expect(editPanel(page)).toBeVisible();
    await expect(page.locator('#input-cashflow-edit-amount')).toHaveValue('120');
    await page.locator('#input-cashflow-edit-amount').fill('125,5');
    await page.locator('#input-cashflow-edit-description').fill('Quota rifugio Anna R.');
    await page.locator('#btn-cashflow-save-edit').click();
    await expect(editPanel(page)).toBeHidden();
    const toast = toastWith(page, 'Movimento aggiornato');
    await expect(toast).toBeVisible();
    await expect
      .poll(async () => (await driveLedger(page)).transactions.find((t) => t.id === 'tx-a'))
      .toMatchObject({ income: 125.5, description: 'Quota rifugio Anna R.', relatedMemberName: 'Anna Rossi' });

    await toast.getByRole('button', { name: 'Annulla' }).click();
    await expect
      .poll(async () => (await driveLedger(page)).transactions.find((t) => t.id === 'tx-a'))
      .toMatchObject({ income: 120, description: 'Quota rifugio Anna', relatedMemberName: 'Anna Rossi' });
  });

  test('importo vuoto in modifica: errore sotto il campo, niente salvato', async ({ page }) => {
    await startOnLedger(page);
    await ledger(page).getByRole('button', { name: 'Modifica Volantini' }).click();
    await page.locator('#input-cashflow-edit-amount').fill('');
    await page.locator('#btn-cashflow-save-edit').click();
    await expect(editPanel(page).getByText('Scrivi un importo maggiore di zero, es. 20,50')).toBeVisible();
    await expect(page.locator('#input-cashflow-edit-amount')).toBeFocused();
    expect((await driveLedger(page)).transactions.find((t) => t.id === 'tx-d')?.expense).toBe(40.5);
  });

  test('"Elimina" senza "Sei sicuro?"; Annulla rimette il movimento e il collegamento della ricevuta', async ({ page }) => {
    failOnBrowserDialogs(page);
    await startOnLedger(page);
    await rowMenu(page, 'Quota rifugio Anna').click();
    await page.getByRole('menuitem', { name: 'Elimina', exact: true }).click();
    const toast = toastWith(page, 'Movimento eliminato');
    await expect(toast).toBeVisible();
    await expect(ledgerRows(page)).toHaveCount(3);
    await expect.poll(async () => (await driveLedger(page)).transactions.map((t) => t.id)).toEqual(['tx-b', 'tx-c', 'tx-d']);
    expect((await driveLedger(page)).receipts[0].transactionId).toBeUndefined();

    await toast.getByRole('button', { name: 'Annulla' }).click();
    await expect
      .poll(async () => (await driveLedger(page)).transactions.map((t) => t.id))
      .toEqual(['tx-a', 'tx-b', 'tx-c', 'tx-d']);
    expect((await driveLedger(page)).receipts[0].transactionId).toBe('tx-a');
  });

  test('selezione multipla: barra, "Elimina selezionati (2)" senza conferma, Annulla li rimette in ordine', async ({ page }) => {
    failOnBrowserDialogs(page);
    await startOnLedger(page);
    await ledger(page).getByRole('checkbox', { name: 'Seleziona Compenso guida' }).check();
    await ledger(page).getByRole('checkbox', { name: 'Seleziona Volantini' }).check();
    const bar = page.locator('#cashflow-bulk-selection-bar');
    await expect(bar).toContainText('2 selezionati');
    await expect(page.locator('#btn-cashflow-select-all-filtered')).toHaveText('Seleziona tutti i 4 mostrati');
    await page.locator('#btn-cashflow-select-all-filtered').click();
    await expect(bar).toContainText('4 selezionati');
    await expect(page.locator('#checkbox-cashflow-select-all')).toBeChecked();
    await bar.getByRole('button', { name: 'Deseleziona' }).click();
    await expect(bar).toHaveCount(0);

    await ledger(page).getByRole('checkbox', { name: 'Seleziona Compenso guida' }).check();
    await ledger(page).getByRole('checkbox', { name: 'Seleziona Volantini' }).check();
    await page.locator('#btn-cashflow-bulk-delete-selected').click();
    const toast = toastWith(page, '2 movimenti eliminati');
    await expect(toast).toBeVisible();
    await expect.poll(async () => (await driveLedger(page)).transactions.map((t) => t.id)).toEqual(['tx-a', 'tx-c']);
    await toast.getByRole('button', { name: 'Annulla' }).click();
    await expect
      .poll(async () => (await driveLedger(page)).transactions.map((t) => t.id))
      .toEqual(['tx-a', 'tx-b', 'tx-c', 'tx-d']);
  });

  test('"Associa a un evento" apre la modifica sul campo Evento; il movimento entra nell\'evento', async ({ page }) => {
    await startOnLedger(page);
    await rowMenu(page, 'Compenso guida').click();
    await page.getByRole('menuitem', { name: 'Associa a un evento' }).click();
    await expect(editPanel(page)).toBeVisible();
    await page.locator('#select-cashflow-edit-event').selectOption('ev-1');
    await page.locator('#btn-cashflow-save-edit').click();
    await expect
      .poll(async () => (await driveLedger(page)).transactions.find((t) => t.id === 'tx-b')?.relatedEventId)
      .toBe('ev-1');
    await expect(ledger(page).getByRole('row', { name: /Compenso guida/ })).toContainText('Evento: Uscita al rifugio');
  });

  test('"Emetti ricevuta" solo per le entrate', async ({ page }) => {
    await startOnLedger(page);
    await rowMenu(page, 'Volantini').click();
    await expect(page.getByRole('menuitem', { name: 'Emetti ricevuta' })).toHaveCount(0);
    await page.keyboard.press('Escape');
    await rowMenu(page, 'Tessera Bruno').click();
    await expect(page.getByRole('menuitem', { name: 'Emetti ricevuta' })).toBeVisible();
  });

  test('"Carica giustificativo su Drive": senza conferma del browser, file su Drive, link nella riga', async ({ page }) => {
    await startOnLedger(page);
    failOnBrowserDialogs(page);
    const chooser = page.waitForEvent('filechooser');
    await rowMenu(page, 'Volantini').click();
    await page.getByRole('menuitem', { name: 'Carica giustificativo su Drive' }).click();
    await (await chooser).setFiles({ name: 'fattura.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4') });
    await expect
      .poll(async () => (await driveLedger(page)).transactions.find((t) => t.id === 'tx-d')?.invoiceArchivedUrl ?? '')
      .not.toBe('');
    await expect(ledger(page).getByRole('row', { name: /Volantini/ }).getByRole('link', { name: 'Giustificativo su Drive' })).toBeVisible();
  });

  test('"Possibile doppio" nella riga mentre la finestra dei duplicati è aperta', async ({ page }) => {
    const nine = new Date(Date.now() - 9 * 86_400_000);
    const old = `${nine.getFullYear()}-${String(nine.getMonth() + 1).padStart(2, '0')}-${String(nine.getDate()).padStart(2, '0')}`;
    await startWithFunds(
      page,
      `db.profile.activeYear = ${new Date().getFullYear()};
       db.transactions = [{ id: 'tx-old', date: '${old}', category: 'Evento', income: 130, expense: null, method: 'Bonifico',
         description: 'Caparra Rifugio Mario Rossi' }];`,
    );
    await registerIncome(page, '130', 'Saldo Rifugio Rossi Mario');
    await expect(page.locator('#duplicate-modal-title')).toBeVisible();
    await expect(ledger(page).getByText('Possibile doppio')).toHaveCount(2);
    await duplicatesWindow(page).getByRole('button', { name: 'Chiudi', exact: true }).click();
    await expect(ledger(page).getByText('Possibile doppio')).toHaveCount(0);
  });

  test('con la scheda in sola lettura la modifica non si salva e il pannello resta aperto', async ({ context }) => {
    const first = await context.newPage();
    await startOnLedger(first);
    await ledger(first).getByRole('button', { name: 'Modifica Volantini' }).click();
    await first.locator('#input-cashflow-edit-amount').fill('99');
    const second = await context.newPage();
    await second.goto('/');
    await second.locator('#other-tab-overlay').getByRole('button', { name: 'Usa questa scheda' }).click();
    await expect(first.locator('#other-tab-overlay')).toBeVisible({ timeout: 10_000 });

    // Si chiama il pulsante direttamente, per provare che è l'app a rifiutare.
    await first.locator('#btn-cashflow-save-edit').dispatchEvent('click');
    await expect(first.getByText('Modifica NON salvata')).toBeVisible();
    await first.waitForTimeout(500);
    expect(await first.getByText('Movimento aggiornato').count()).toBe(0);
    await expect(first.locator('#input-cashflow-edit-amount')).toHaveValue('99');
    expect((await driveLedger(first)).transactions.find((t) => t.id === 'tx-d')?.expense).toBe(40.5);
  });

  test('a 1280 px la tabella sta nel riquadro: niente importi nascosti sotto le azioni', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await startOnLedger(page);
    const fits = await ledger(page)
      .locator('table')
      .evaluate((table) => table.scrollWidth <= (table.parentElement as HTMLElement).clientWidth);
    expect(fits).toBe(true);
    await expect(ledger(page).getByRole('row', { name: /Volantini/ })).toContainText('−40,50');
  });

  test('accessibilità di movimenti, selezione e pannello di modifica (axe)', async ({ page }) => {
    await startOnLedger(page);
    await ledger(page).getByRole('checkbox', { name: 'Seleziona Volantini' }).check();
    await expectNoAxeViolations(page, '[data-testid="cashflow-ledger"]');
    await ledger(page).getByRole('button', { name: 'Modifica Volantini' }).click();
    await expect(editPanel(page)).toBeVisible();
    await expectNoAxeViolations(page, 'dialog[open]');
  });
});

test.describe('Movimenti (telefono)', () => {
  test('lista senza scorrimento orizzontale; filtri dietro "Filtri"; toccare la causale apre la modifica', async ({ page }) => {
    await startOnLedger(page);
    // Si entra da computer (il pulsante di accesso sta nella barra laterale), poi si passa a 390 px.
    await page.setViewportSize(PHONE);
    await expect(ledger(page).locator('table')).toHaveCount(0);
    await expect(ledger(page).getByRole('listitem')).toHaveCount(4);
    await expect(ledger(page)).toContainText('−40,50');
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);

    await expect(ledger(page).getByLabel('Categoria')).toHaveCount(0);
    await ledger(page).getByRole('button', { name: 'Filtri', exact: true }).click();
    await ledger(page).getByLabel('Categoria').selectOption('Staff');
    await expect(ledger(page).getByRole('button', { name: 'Filtri (1)' })).toBeVisible();
    await expect(ledger(page).getByRole('listitem')).toHaveCount(1);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);

    await ledger(page).getByRole('button', { name: 'Compenso guida', exact: true }).click();
    await expect(editPanel(page)).toBeVisible();
    await expect(page.locator('#input-cashflow-edit-amount')).toHaveValue('80');
  });
});

// Redesign tappa 2b-2d — spese ricorrenti e finestra dei duplicati.
interface DriveRecurring {
  plans: { id: string; title: string; amount: number; durationMode: string; maxInstallments?: number; endDate?: string }[];
  txs: { id: string; recurringPlanId?: string; date: string; expense: number | null }[];
}
const driveRecurring = (p: Page): Promise<DriveRecurring> =>
  p.evaluate(() => {
    const db = JSON.parse((window as any).__drive.content);
    return {
      plans: db.recurringExpenses || [],
      txs: (db.transactions || []).filter((t: any) => t.recurringPlanId),
    };
  });
const recurringSection = (p: Page) => p.locator('#cashflow-recurring-expenses-panel');
const recurringPanel = (p: Page) => p.getByRole('dialog', { name: 'Nuova spesa ricorrente' });
const TENDE = {
  id: 'rec-1', title: 'Tende', category: 'Acquisto Strumenti', amount: 85, method: 'Bonifico', frequency: 'mensile',
  durationMode: 'numero_rate', startDate: '2027-01-15', maxInstallments: 3, active: true,
};

async function expandRecurring(page: Page) {
  const toggle = page.locator('#btn-toggle-recurring-expenses-panel');
  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-expanded', 'true');
}

test.describe('Spese ricorrenti (computer)', () => {
  test('modello "Rate per 6 mesi" con "85,50": sei rate su Drive; Annulla toglie piano e rate', async ({ page }) => {
    await startWithFunds(page);
    failOnBrowserDialogs(page);
    await page.locator('#btn-open-new-recurring-expense').click();
    await expect(recurringPanel(page)).toBeVisible();
    await page.locator('#preset-recurring-6-months').click();
    await expect(page.locator('#input-recurring-amount')).toHaveValue('85,00');
    await expect(page.locator('#input-recurring-installments')).toHaveValue('6');
    await page.locator('#input-recurring-amount').fill('85,50');
    await expect(recurringPanel(page)).toContainText(/In tutto 513,00\s€/);
    await page.locator('#btn-save-recurring-expense').click();
    await expect(recurringPanel(page)).toBeHidden();

    const saved = toastWith(page, 'Spesa ricorrente salvata e 6 rate registrate');
    await expect(saved).toBeVisible();
    await expect.poll(async () => (await driveRecurring(page)).txs.length, { timeout: 15_000 }).toBe(6);
    const db = await driveRecurring(page);
    expect(db.plans).toHaveLength(1);
    expect(db.plans[0]).toMatchObject({ amount: 85.5, durationMode: 'numero_rate', maxInstallments: 6 });
    expect(db.txs.every((t) => t.expense === 85.5 && t.recurringPlanId === db.plans[0].id)).toBe(true);

    await saved.getByRole('button', { name: 'Annulla' }).click();
    await expect
      .poll(async () => {
        const d = await driveRecurring(page);
        return [d.plans.length, d.txs.length];
      }, { timeout: 15_000 })
      .toEqual([0, 0]);
  });

  test('errori in chiaro con il focus; "Senza fine" senza rate in cassa; ricerca "canone"', async ({ page }) => {
    await startWithFunds(page);
    await page.getByRole('combobox', { name: 'Cerca una funzione' }).fill('canone');
    await page.getByRole('option', { name: /Nuova spesa ricorrente/ }).first().click();
    await expect(recurringPanel(page)).toBeVisible();

    await page.locator('#btn-save-recurring-expense').click();
    await expect(recurringPanel(page)).toContainText('Scrivi una descrizione');
    await expect(page.locator('#input-recurring-title')).toBeFocused();
    await page.locator('#input-recurring-title').fill('Affitto magazzino');
    await page.locator('#input-recurring-amount').fill('abc');
    await page.locator('#input-recurring-installments').fill('121');
    await page.locator('#btn-save-recurring-expense').click();
    await expect(page.locator('#input-recurring-amount')).toBeFocused();
    await expect(recurringPanel(page)).toContainText('Scrivi un importo maggiore di zero');
    await expect(recurringPanel(page)).toContainText('Scrivi un numero intero da 1 a 120');

    await page.locator('#input-recurring-amount').fill('40');
    await recurringPanel(page).getByLabel('Fino a una data').check();
    await recurringPanel(page).getByLabel('Ultima scadenza').fill('2027-01-10');
    await page.locator('#btn-save-recurring-expense').click();
    await expect(recurringPanel(page)).toContainText('Scegli una data uguale o successiva alla prima scadenza');

    await recurringPanel(page).getByLabel('Senza fine').check();
    await page.locator('#select-recurring-frequency').selectOption({ label: 'Ogni 3 mesi' });
    await recurringPanel(page).getByLabel('Registra subito in cassa le rate del 2027').uncheck();
    await page.locator('#btn-save-recurring-expense').click();
    const saved = toastWith(page, 'Spesa ricorrente salvata');
    await expect(saved).toBeVisible();
    await expect(saved).not.toContainText('rate registrate');
    await expect.poll(async () => (await driveRecurring(page)).plans.length, { timeout: 15_000 }).toBe(1);
    const db = await driveRecurring(page);
    expect(db.plans[0]).toMatchObject({ title: 'Affitto magazzino', amount: 40, durationMode: 'indeterminata' });
    expect(db.plans[0].maxInstallments).toBeUndefined();
    expect(db.txs).toHaveLength(0);
  });

  test('registra la prossima rata e tutte, con Annulla; calendario; elimina piano con Annulla', async ({ page }) => {
    await startWithFunds(page, `db.recurringExpenses = [${JSON.stringify(TENDE)}];`);
    failOnBrowserDialogs(page);
    await expect(page.locator('#btn-toggle-recurring-expenses-panel')).toHaveAttribute('aria-expanded', 'false');
    await expandRecurring(page);
    const section = recurringSection(page);
    await expect(section).toContainText('0 di 3 rate registrate');

    await section.getByRole('button', { name: 'Registra la rata del 15/01/2027' }).click();
    const one = toastWith(page, 'Rata registrata');
    await expect(one).toBeVisible();
    await expect.poll(async () => (await driveRecurring(page)).txs.length, { timeout: 15_000 }).toBe(1);
    await one.getByRole('button', { name: 'Annulla' }).click();
    await expect.poll(async () => (await driveRecurring(page)).txs.length, { timeout: 15_000 }).toBe(0);

    await section.getByRole('button', { name: 'Registra la rata del 15/01/2027' }).click();
    await expect(section).toContainText('1 di 3 rate registrate');
    const all = page.locator('#btn-register-all-recurring-year');
    await expect(all).toHaveText(/Registra tutte le rate \(2 · 170,00\s€\)/);
    await all.click();
    const two = toastWith(page, '2 rate registrate');
    await expect(two).toBeVisible();
    await expect.poll(async () => (await driveRecurring(page)).txs.length, { timeout: 15_000 }).toBe(3);
    await expect(section).toContainText('Tutte le rate registrate');
    await expect(all).toHaveCount(0);
    await two.getByRole('button', { name: 'Annulla' }).click();
    await expect.poll(async () => (await driveRecurring(page)).txs.length, { timeout: 15_000 }).toBe(1);

    const calendar = section.getByRole('button', { name: 'Calendario delle rate (3)' });
    await calendar.click();
    await expect(calendar).toHaveAttribute('aria-expanded', 'true');
    await expect(section.getByText('Registrata', { exact: true })).toHaveCount(1);
    await section.getByRole('button', { name: /^Registra Rata 3\/3/ }).click();
    await expect.poll(async () => (await driveRecurring(page)).txs.map((t) => t.date).sort(), { timeout: 15_000 })
      .toEqual(['2027-01-15', '2027-03-15']);

    await section.getByRole('button', { name: 'Altre azioni per Tende' }).click();
    await page.getByRole('menuitem', { name: 'Elimina piano' }).click();
    const deleted = toastWith(page, 'Piano eliminato. I movimenti già registrati restano.');
    await expect(deleted).toBeVisible();
    await expect.poll(async () => (await driveRecurring(page)).plans.length, { timeout: 15_000 }).toBe(0);
    expect((await driveRecurring(page)).txs).toHaveLength(2);
    await deleted.getByRole('button', { name: 'Annulla' }).click();
    await expect.poll(async () => (await driveRecurring(page)).plans.map((p) => p.id), { timeout: 15_000 }).toEqual(['rec-1']);
  });

  test('accessibilità del riquadro e del pannello', async ({ page }) => {
    await startWithFunds(page, `db.recurringExpenses = [${JSON.stringify(TENDE)}];`);
    await expandRecurring(page);
    await recurringSection(page).getByRole('button', { name: 'Calendario delle rate (3)' }).click();
    await expectNoAxeViolations(page, '#cashflow-recurring-expenses-panel');
    await page.locator('#btn-open-new-recurring-expense').click();
    await expect(recurringPanel(page)).toBeVisible();
    await expectNoAxeViolations(page, 'dialog[open]');
  });
});

test.describe('Spese ricorrenti (telefono)', () => {
  test('riquadro e pannello senza scorrimento orizzontale', async ({ page }) => {
    await startWithFunds(page, `db.recurringExpenses = [${JSON.stringify({ ...TENDE, title: LONG_NAME })}];`);
    await page.setViewportSize(PHONE);
    await expandRecurring(page);
    await recurringSection(page).getByRole('button', { name: 'Calendario delle rate (3)' }).click();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await page.locator('#btn-open-new-recurring-expense').click();
    await expect(recurringPanel(page)).toBeVisible();
    const fits = await page.evaluate(() => {
      const dialog = document.querySelector('dialog[open]') as HTMLElement;
      return dialog.scrollWidth <= dialog.clientWidth;
    });
    expect(fits).toBe(true);
  });
});

const duplicatesWindow = (p: Page) => p.getByRole('dialog', { name: 'Possibili movimenti doppi' });

/** Un incasso di 9 giorni fa e uno uguale registrato ora: la finestra dei doppi si apre da sola. */
async function startWithDuplicate(page: Page) {
  const nine = new Date(Date.now() - 9 * 86_400_000);
  const old = `${nine.getFullYear()}-${String(nine.getMonth() + 1).padStart(2, '0')}-${String(nine.getDate()).padStart(2, '0')}`;
  await startWithFunds(
    page,
    `db.profile.activeYear = ${new Date().getFullYear()};
     db.transactions = [{ id: 'tx-old', date: '${old}', category: 'Evento', income: 130, expense: null, method: 'Bonifico',
       description: 'Caparra Rifugio Mario Rossi' }];`,
  );
  await registerIncome(page, '130', 'Saldo Rifugio Rossi Mario');
  await expect(duplicatesWindow(page)).toBeVisible();
}

const driveDescriptions = async (p: Page) => (await driveTxs(p)).map((t) => t.description).sort();

test.describe('Finestra dei duplicati', () => {
  test('doppi suggeriti già scelti; elimina senza conferma e Annulla dentro la finestra', async ({ page }) => {
    await startWithDuplicate(page);
    failOnBrowserDialogs(page);
    const win = duplicatesWindow(page);
    await expect(page.locator('#duplicate-modal-title')).toHaveText('Possibili movimenti doppi');
    await expect(win.getByRole('checkbox', { name: /Saldo Rifugio Rossi Mario/ })).toBeChecked();
    await expect(win.getByRole('checkbox', { name: /Caparra Rifugio Mario Rossi/ })).not.toBeChecked();
    await expect(win).toContainText(/1 selezionato · 130,00\s€/);
    await expect(win).toContainText('Entro 9 giorni');

    await page.locator('#btn-delete-selected-duplicates').click();
    const status = win.getByRole('status').filter({ hasText: 'Movimento eliminato' });
    await expect(status).toBeVisible();
    await expect(win).toContainText('Nessun movimento doppio');
    await expect.poll(() => driveDescriptions(page), { timeout: 15_000 }).toEqual(['Caparra Rifugio Mario Rossi']);

    await status.getByRole('button', { name: 'Annulla' }).click();
    await expect
      .poll(() => driveDescriptions(page), { timeout: 15_000 })
      .toEqual(['Caparra Rifugio Mario Rossi', 'Saldo Rifugio Rossi Mario']);
    await expect(win.getByRole('checkbox', { name: /Saldo Rifugio Rossi Mario/ })).toBeVisible();

    await expectNoAxeViolations(page, 'dialog[open]');
  });

  test('selezione di tutte le righe; elimina una sola riga dal suo pulsante', async ({ page }) => {
    await startWithDuplicate(page);
    const win = duplicatesWindow(page);
    await page.locator('#btn-select-all-group-rows').click();
    await expect(win).toContainText(/2 selezionati · 260,00\s€/);
    await expect(page.locator('#btn-select-all-group-rows')).toHaveText('Deseleziona tutte');
    await page.locator('#btn-select-all-group-rows').click();
    await expect(page.locator('#btn-delete-selected-duplicates')).toBeDisabled();
    await page.locator('#btn-select-suggested-duplicates').click();
    await expect(win).toContainText(/1 selezionato/);

    await win.getByRole('button', { name: 'Elimina Caparra Rifugio Mario Rossi' }).click();
    await expect.poll(() => driveDescriptions(page), { timeout: 15_000 }).toEqual(['Saldo Rifugio Rossi Mario']);
  });

  test('modalità salvata su Drive; "Non è un doppio", "Ripristina" e "ignora tutti"', async ({ page }) => {
    await startWithDuplicate(page);
    const win = duplicatesWindow(page);
    const mode = win.getByRole('group', { name: 'Controllo dei doppi' });
    await expect(mode.getByRole('button', { name: 'Entro 10 giorni' })).toHaveAttribute('aria-pressed', 'true');
    await mode.getByRole('button', { name: 'Solo lo stesso giorno' }).click();
    await expect
      .poll(() => page.evaluate(() => JSON.parse((window as any).__drive.content).profile.duplicateDetectionMode), {
        timeout: 15_000,
      })
      .toBe('same_day');
    await expect(win).toContainText('Nessun movimento doppio');
    await mode.getByRole('button', { name: 'Entro 10 giorni' }).click();
    await expect(win.getByRole('button', { name: 'Non è un doppio' })).toBeVisible();

    await win.getByRole('button', { name: 'Non è un doppio' }).click();
    await expect(win).toContainText('Nessun movimento doppio');
    await win.getByRole('button', { name: 'Ripristina 1 gruppo ignorato' }).click();
    await expect(win.getByRole('button', { name: 'Non è un doppio' })).toBeVisible();

    await page.locator('#btn-ignore-all-duplicate-groups').click();
    await expect(win.getByRole('status')).toContainText('Gruppi segnati come controllati');
    await expect(win).toContainText('Nessun movimento doppio');
    await win.getByRole('button', { name: 'Chiudi', exact: true }).click();
    await expect(win).toBeHidden();
  });
});
