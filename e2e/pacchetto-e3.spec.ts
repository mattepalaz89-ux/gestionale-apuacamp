// Pacchetto E-3: compensi dello staff con tre tipi chiari e una sola scheda «Compenso», sul finto Google Drive.
// SE UN TEST FALLISCE: una di queste funzioni non fa più quello che l'utente ha chiesto. Correggi la modifica, non il test.
import { expect, test, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { login, openApp, setDriveDb, waitDriveLoaded } from './helpers';

const PHONE = { width: 390, height: 844 };
const YEAR = new Date().getFullYear();
const nav = (p: Page) => p.getByRole('navigation', { name: 'Navigazione principale' });
const toast = (p: Page, text: string | RegExp) => p.getByRole('status').filter({ hasText: text });
const panel = (p: Page, name: string) => p.getByRole('dialog', { name, exact: true });
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const driveTxs = (p: Page): Promise<any[]> =>
  p.evaluate(() => JSON.parse((window as any).__drive.content).transactions);
const EDIT_ANNA = 'Modifica Anna Bianchi - Quota lavoro sportivo dilettantistico';
const kindOf = async (p: Page, id: string) => (await driveTxs(p)).find((t) => t.id === id)?.staffPaymentKind;

async function expectNoAxeViolations(page: Page, selector: string) {
  const results = await new AxeBuilder({ page })
    .include(selector)
    .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
    .analyze();
  expect(results.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)).toEqual([]);
}

const STAFF = [
  { id: 'st-1', name: 'Anna Bianchi', role: 'Istruttrice', otherAssociationsCompensation: 0 },
  { id: 'st-2', name: 'Sara Ferrari', role: 'Guida', defaultPaymentKind: 'partita_iva' },
];
const TXS = [
  {
    id: 'tx-a',
    date: `${YEAR}-01-02`,
    category: 'Staff',
    method: 'Bonifico',
    income: null,
    expense: 4000,
    description: 'Anna Bianchi - Quota lavoro sportivo dilettantistico',
    staffId: 'st-1',
    staffPaymentKind: 'compenso_sportivo',
    relatedMemberName: 'Anna Bianchi',
  },
  // Tipo di prima: diventa lavoro sportivo, la soglia resta quella di oggi.
  {
    id: 'tx-old',
    date: `${YEAR}-01-03`,
    category: 'Staff',
    method: 'Bonifico',
    income: null,
    expense: 1000,
    description: 'Sara Ferrari - Servizi guida ed escursioni (Apuane)',
    staffId: 'st-2',
    staffPaymentKind: 'servizi_guida',
    relatedMemberName: 'Sara Ferrari',
  },
  {
    id: 'tx-p',
    date: `${YEAR}-01-05`,
    category: 'Staff',
    method: 'Bonifico',
    income: null,
    expense: 300,
    description: 'Sara Ferrari - Prestazione con partita IVA (Fattura 7)',
    staffId: 'st-2',
    staffPaymentKind: 'partita_iva',
    relatedMemberName: 'Sara Ferrari',
  },
];

async function start(page: Page, section: 'Staff e compensi' | 'Cassa' = 'Staff e compensi') {
  await openApp(page);
  await setDriveDb(
    page,
    new Function(
      'db',
      `db.profile.activeYear = ${YEAR};
       db.profile.staffThresholds = { inpsExemption: 5000, irpefExemption: 15000, warningPercent: 80 };
       db.staff = ${JSON.stringify(STAFF)};
       db.transactions = ${JSON.stringify(TXS)};
       db.events = [{ id: 'ev-1', name: 'Uscita al rifugio', category: 'rifugio', date: '${YEAR}-05-15',
         location: 'Rifugio', memberPrice: 100, nonMemberPrice: 120, status: 'aperto' }];`,
    ) as (db: unknown) => void,
  );
  await login(page);
  await waitDriveLoaded(page);
  await nav(page).getByRole('button', { name: section, exact: true }).click();
  if (section === 'Staff e compensi') await expect(page.getByTestId('staff-payments')).toBeVisible();
  else await expect(page.getByTestId('cash-header')).toBeVisible();
}

test.describe('Compensi dello staff (computer)', () => {
  test('Sara di solito Partita IVA: fuori soglia; scegliendo lavoro sportivo una riga lo ricorda', async ({ page }) => {
    await start(page);
    const sara = page.getByTestId('staff-card-st-2');
    // Il vecchio «Servizi guida» è diventato lavoro sportivo: 1.000 € nella soglia; la fattura da 300 € a parte.
    await expect(sara).toContainText(/Soglia INPS: 1\.?000,00\s€ su 5\.?000,00\s€/);
    await expect(sara).toContainText(/Partita IVA\s*300,00\s€/);
    await expect(page.getByTestId('staff-payment-tx-old')).toContainText('Lavoro sportivo');

    await page.getByRole('button', { name: 'Altre azioni per Sara Ferrari' }).click();
    await page.getByRole('menuitem', { name: 'Registra compenso' }).click();
    const pay = panel(page, 'Registra compenso');
    await expect(pay.locator('#select-staff-pay-worker')).toHaveValue('st-2');
    await expect(pay.getByLabel('Partita IVA')).toBeChecked();
    await expect(pay.getByTestId('staff-pay-thresholds')).toHaveText('Non conta nella soglia.');
    await expect(pay.getByTestId('staff-pay-usual')).toHaveCount(0);
    await expect(pay.getByText('Importo versato (€)')).toBeVisible();
    await expect(pay).not.toContainText(/netto/i);

    // Chi registra sceglie un altro tipo: la soglia torna e una riga dice cosa si fa di solito.
    await pay.locator('#input-staff-pay-amount').fill('500');
    await pay.getByLabel('Lavoro sportivo').check();
    await expect(pay.getByTestId('staff-pay-usual')).toHaveText('Di solito: Partita IVA.');
    await expect(pay.getByTestId('staff-pay-thresholds')).toContainText(
      /Dopo questo pagamento: 1\.?500,00\s€ su 5\.?000,00\s€/,
    );
    await pay.getByLabel('Partita IVA').check();
    await expect(pay.getByTestId('staff-pay-usual')).toHaveCount(0);

    await pay.locator('#input-staff-pay-notes').fill('Fattura 12');
    await pay.locator('#select-staff-pay-event').selectOption('ev-1');
    await pay.locator('#btn-staff-pay-save').click();
    await expect(toast(page, 'Compenso di Sara Ferrari registrato in Cassa')).toBeVisible();
    await expect
      .poll(
        async () =>
          (await driveTxs(page))
            .filter((t) => t.staffId === 'st-2' && t.expense === 500)
            .map((t) => `${t.staffPaymentKind}|${t.relatedEventId}|${t.description}`),
        { timeout: 15_000 },
      )
      .toEqual(['partita_iva|ev-1|Sara Ferrari - Prestazione con partita IVA (Fattura 12)']);
    await expect(sara).toContainText(/Soglia INPS: 1\.?000,00\s€ su 5\.?000,00\s€/);
    await expect(sara).toContainText(/Partita IVA\s*800,00\s€/);
  });

  test('modifica dal registro: stesso modulo; da lavoro sportivo a rimborso esce dalla soglia; Annulla', async ({
    page,
  }) => {
    await start(page);
    await page.getByRole('button', { name: `Modifica il compenso del 02/01/${YEAR} di Anna Bianchi` }).click();
    const edit = panel(page, 'Modifica compenso');
    await expect(edit.getByLabel('Lavoro sportivo')).toBeChecked();
    await expect(edit.locator('#input-staff-pay-amount')).toHaveValue('4000');
    await edit.getByLabel('Rimborso spese').check();
    await expect(edit.getByTestId('staff-pay-thresholds')).toHaveText('Non conta nella soglia.');
    await edit.locator('#btn-staff-pay-save').click();
    await expect(edit).toHaveCount(0);
    await expect.poll(() => kindOf(page, 'tx-a'), { timeout: 15_000 }).toBe('rimborso_spese');
    await expect(page.getByTestId('staff-card-st-1')).toContainText(/Soglia INPS: 0,00\s€ su 5\.?000,00\s€/);

    await toast(page, 'Compenso di Anna Bianchi modificato').getByRole('button', { name: 'Annulla' }).click();
    await expect.poll(() => kindOf(page, 'tx-a'), { timeout: 15_000 }).toBe('compenso_sportivo');
    await expect(page.getByTestId('staff-card-st-1')).toContainText(/Soglia INPS: 4\.?000,00\s€ su 5\.?000,00\s€/);
  });

  test('quietanza: la frase del D.Lgs. 36/2021 solo per il lavoro sportivo', async ({ page }) => {
    await start(page);
    await page.getByRole('button', { name: `Quietanza del 05/01/${YEAR} per Sara Ferrari` }).click();
    const vat = panel(page, `Quietanza del 05/01/${YEAR} per Sara Ferrari`).frameLocator(
      'iframe[title="Anteprima della quietanza"]',
    );
    await expect(vat.locator('body')).toContainText('Quietanza di pagamento fattura');
    await expect(vat.locator('body')).not.toContainText('36/2021');
    await page.keyboard.press('Escape');

    await page.getByRole('button', { name: `Quietanza del 02/01/${YEAR} per Anna Bianchi` }).click();
    const sport = panel(page, `Quietanza del 02/01/${YEAR} per Anna Bianchi`).frameLocator(
      'iframe[title="Anteprima della quietanza"]',
    );
    await expect(sport.locator('body')).toContainText('Quietanza di pagamento compenso sportivo');
    await expect(sport.locator('body')).toContainText('36/2021');
  });

  test('Cassa: spesa Staff → «Apri come compenso» con i dati scritti; modificare un compenso apre la stessa scheda', async ({
    page,
  }) => {
    await start(page, 'Cassa');
    await page.getByTestId('cash-header').getByRole('button', { name: 'Registra spesa' }).click();
    const expense = page.getByRole('dialog', { name: 'Registra spesa' });
    await expense.locator('#input-cashflow-new-amount').fill('90');
    await expense.getByLabel('Causale').fill('Accompagnamento');
    await expect(expense.locator('#btn-cashflow-open-staff-pay')).toHaveCount(0);
    await expense.getByLabel('Categoria').selectOption('Staff');
    await expect(expense.getByLabel('Collaboratore')).toHaveCount(0);
    await expense.locator('#btn-cashflow-open-staff-pay').click();

    const pay = panel(page, 'Registra compenso');
    await expect(expense).toHaveCount(0);
    await expect(pay.locator('#input-staff-pay-amount')).toHaveValue('90');
    await expect(pay.locator('#input-staff-pay-notes')).toHaveValue('Accompagnamento');
    await pay.locator('#select-staff-pay-worker').selectOption('st-2');
    await expect(pay.getByLabel('Partita IVA')).toBeChecked();
    await pay.locator('#btn-staff-pay-save').click();
    await expect(toast(page, 'Compenso di Sara Ferrari registrato in Cassa')).toBeVisible();
    await expect
      .poll(async () => (await driveTxs(page)).filter((t) => t.expense === 90).map((t) => t.description), {
        timeout: 15_000,
      })
      .toEqual(['Sara Ferrari - Prestazione con partita IVA (Accompagnamento)']);

    const ledger = page.getByRole('region', { name: 'Movimenti' });
    await ledger.getByRole('button', { name: EDIT_ANNA }).click();
    await expect(panel(page, 'Modifica compenso')).toBeVisible();
    await expect(page.getByRole('dialog', { name: 'Modifica movimento' })).toHaveCount(0);
  });
});

test.describe('Compensi dello staff (telefono)', () => {
  test('scheda «Compenso» a 390 px: niente scorrimento orizzontale, nessun problema di accessibilità', async ({
    page,
  }) => {
    await start(page);
    await page.setViewportSize(PHONE);
    await page.getByRole('button', { name: 'Altre azioni per Sara Ferrari' }).click();
    await page.getByRole('menuitem', { name: 'Registra compenso' }).click();
    const pay = panel(page, 'Registra compenso');
    await pay.getByLabel('Lavoro sportivo').check();
    await expect(pay.getByTestId('staff-pay-usual')).toBeVisible();
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
    await expectNoAxeViolations(page, 'dialog[open]');
  });
});
