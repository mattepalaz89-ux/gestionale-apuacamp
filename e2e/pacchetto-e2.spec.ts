// Pacchetto E-2: buoni regalo — emissione con incasso e ricevuta, buoni in sospeso, uso nelle iscrizioni,
// usi a mano con «Annulla», immagine personalizzabile del buono, avvisi in «Oggi».
// SE UN TEST FALLISCE: correggi la modifica, non il test.
import { expect, test, type Locator, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { login, openApp, setDriveDb, waitDriveLoaded } from './helpers';

const nav = (p: Page) => p.getByRole('navigation', { name: 'Navigazione principale' });
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const drive = (p: Page): Promise<any> => p.evaluate(() => JSON.parse((window as any).__drive.content));
const toast = (p: Page, text: string | RegExp) => p.getByRole('status').filter({ hasText: text });
const panel = (p: Page, name: string | RegExp) => p.getByRole('dialog', { name });

const iso = (offsetDays: number) => {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const display = (isoDate: string) => isoDate.split('-').reverse().join('/');

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const voucher = (over: Record<string, any> = {}) => ({
  id: 'gv-1',
  code: 'BR-2026-001',
  year: 2026,
  progressive: 1,
  issueDate: iso(-5),
  amount: 50,
  buyerName: 'Nonna Pina',
  beneficiaryMemberId: 'm0',
  beneficiaryName: 'Socio 0',
  paymentMethod: 'Contanti',
  status: 'attivo',
  uses: [],
  ...over,
});

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function start(page: Page, vouchers: any[] = [], extra?: (db: any) => void) {
  await openApp(page);
  await setDriveDb(
    page,
    new Function(
      'db',
      `db.giftVouchers = ${JSON.stringify(vouchers)};
       db.events = [{ id: 'ev-1', name: 'Uscita al rifugio', category: 'rifugio', date: '${iso(40)}',
         location: 'Rifugio', memberPrice: 100, nonMemberPrice: 120, status: 'aperto' }];
       db.bookings = [];`,
    ) as (db: unknown) => void,
  );
  if (extra) await setDriveDb(page, extra);
  await login(page);
  await waitDriveLoaded(page);
}

async function openSection(page: Page, name: string) {
  await nav(page)
    .getByRole('button', { name: new RegExp(`^${name}( \\d+)?$`) })
    .click();
  await expect(page.getByRole('heading', { level: 1, name })).toBeVisible();
}

const pick = async (scope: Locator, label: string, typed: string, option: RegExp) => {
  await scope.getByRole('combobox', { name: label }).fill(typed);
  await scope.getByRole('option', { name: option }).click();
};

async function expectNoAxeViolations(page: Page, selector: string) {
  const results = await new AxeBuilder({ page })
    .include(selector)
    .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
    .exclude('#printable-receipt')
    .analyze();
  expect(results.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)).toEqual([]);
}

test.describe('Nuovo buono regalo', () => {
  test('chi paga non è socio, va a un socio: buono, entrata in Cassa e ricevuta subito per chi paga', async ({
    page,
  }) => {
    await start(page);
    await openSection(page, 'Buoni regalo');
    await expect(page.getByText('Nessun buono regalo')).toBeVisible();
    await page.locator('#btn-vouchers-new').click();
    const form = panel(page, 'Nuovo buono regalo');
    await form.getByLabel('Chi paga (se non è socio)').fill('Nonna Pina');
    await pick(form, 'A chi va (socio)', 'Socio 3', /^Socio 3 ·/);
    await form.getByLabel('Valore (€)').fill('50');
    await form.getByRole('button', { name: 'Registra il buono' }).click();

    // Ricevuta subito, intestata a chi paga.
    await expect(panel(page, 'Ricevuta per Nonna Pina')).toBeVisible();
    await expect(toast(page, /Buono BR-\d{4}-001 registrato: 50,00\s€ in Cassa\./)).toBeVisible();
    await expect.poll(async () => (await drive(page)).giftVouchers?.length ?? 0, { timeout: 15_000 }).toBe(1);
    const db = await drive(page);
    const gv = db.giftVouchers[0];
    expect(gv).toMatchObject({ amount: 50, buyerName: 'Nonna Pina', beneficiaryMemberId: 'm3', status: 'attivo' });
    const tx = db.transactions.find((t: { id: string }) => t.id === gv.transactionId);
    expect(tx).toMatchObject({ income: 50, category: 'Altro', relatedMemberName: 'Nonna Pina' });
    expect(tx.description).toContain('Socio 3');
  });

  test('«Annulla» dopo la registrazione toglie buono ed entrata', async ({ page }) => {
    await start(page);
    await openSection(page, 'Buoni regalo');
    await page.locator('#btn-vouchers-new').click();
    const form = panel(page, 'Nuovo buono regalo');
    await pick(form, 'Chi paga (socio)', 'Socio 1', /^Socio 1 ·/);
    await pick(form, 'A chi va (socio)', 'Socio 2', /^Socio 2 ·/);
    await form.getByLabel('Valore (€)').fill('30');
    await form.getByRole('button', { name: 'Registra il buono' }).click();
    await expect(panel(page, 'Ricevuta per Socio 1')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect.poll(async () => (await drive(page)).giftVouchers?.length ?? 0, { timeout: 15_000 }).toBe(1);
    const txCount = (await drive(page)).transactions.length;
    await toast(page, /Buono BR-\d{4}-001 registrato/)
      .getByRole('button', { name: 'Annulla' })
      .click();
    await expect.poll(async () => (await drive(page)).giftVouchers.length, { timeout: 15_000 }).toBe(0);
    expect((await drive(page)).transactions.length).toBe(txCount - 1);
  });

  test('senza importo e senza chi lo riceve: errori sotto i campi, nessun buono', async ({ page }) => {
    await start(page);
    await openSection(page, 'Buoni regalo');
    await page.locator('#btn-vouchers-new').click();
    const form = panel(page, 'Nuovo buono regalo');
    await form.getByLabel('Chi paga (se non è socio)').fill('Nonna Pina');
    await form.getByRole('button', { name: 'Registra il buono' }).click();
    await expect(form.getByText('Scegli il socio o scrivi il nome di chi riceve il buono.')).toBeVisible();
    await expect(form.getByText('Scrivi un importo maggiore di zero.')).toBeVisible();
    await expect(form).toBeVisible();
    expect((await drive(page)).giftVouchers).toEqual([]);
  });
});

test.describe('Buono in sospeso', () => {
  test('per chi non è ancora socio: «In sospeso», poi «Collega a un socio» con «Annulla»', async ({ page }) => {
    await start(page, [voucher({ beneficiaryMemberId: undefined, beneficiaryName: 'Luca Nuovo' })]);
    await openSection(page, 'Buoni regalo');
    await expect(page.getByTestId('vouchers-summary')).toContainText('1 in sospeso');
    await expect(page.getByTestId('vouchers-list')).toContainText('Luca Nuovo (non ancora socio)');
    await page.locator('#btn-voucher-open-gv-1').click();
    await page.locator('#btn-voucher-link').click();
    const form = panel(page, 'Collega a un socio');
    await pick(form, 'Socio', 'Socio 7', /^Socio 7 ·/);
    await form.getByRole('button', { name: 'Collega' }).click();
    await expect(toast(page, 'Buono BR-2026-001 collegato a Socio 7.')).toBeVisible();
    await expect
      .poll(async () => (await drive(page)).giftVouchers[0].beneficiaryMemberId, { timeout: 15_000 })
      .toBe('m7');
    expect((await drive(page)).giftVouchers[0].beneficiaryName).toBe('Socio 7');
    await toast(page, 'Buono BR-2026-001 collegato a Socio 7.').getByRole('button', { name: 'Annulla' }).click();
    await expect
      .poll(async () => (await drive(page)).giftVouchers[0].beneficiaryMemberId ?? null, { timeout: 15_000 })
      .toBeNull();
    expect((await drive(page)).giftVouchers[0].beneficiaryName).toBe('Luca Nuovo');
  });
});

test.describe('Uso del buono', () => {
  test('nell’iscrizione a un evento: si usa una parte, il resto resta sul buono', async ({ page }) => {
    await start(page, [voucher({ amount: 30 })]);
    await openSection(page, 'Eventi e iscrizioni');
    await page.locator('#btn-events-add-participant').click();
    const form = panel(page, 'Aggiungi iscritto');
    await pick(form, 'Socio in anagrafica', 'Socio 0', /^Socio 0\b/);
    await expect(form.getByText(/Disponibile 30,00\s€/)).toBeVisible();
    await form.getByLabel('Buono regalo da usare (€)').fill('20');
    await form.getByRole('button', { name: 'Conferma iscrizione' }).click();
    await expect(form).toBeHidden();
    await expect.poll(async () => (await drive(page)).giftVouchers[0].uses.length, { timeout: 15_000 }).toBe(1);
    const db = await drive(page);
    const bk = db.bookings.find((b: { memberId?: string }) => b.memberId === 'm0');
    expect(db.giftVouchers[0].uses[0]).toMatchObject({ amount: 20, bookingId: bk.id });

    await openSection(page, 'Buoni regalo');
    await expect(page.getByTestId('vouchers-list')).toContainText(/Resta 10,00\s€ di 30,00\s€/);
    await page.locator('#btn-voucher-open-gv-1').click();
    await expect(page.getByTestId('voucher-uses')).toContainText('iscrizione');
  });

  test('a mano, per un’attività fuori dal gestionale: uso registrato, poi tolto e rimesso con «Annulla»', async ({
    page,
  }) => {
    await start(page, [voucher()]);
    await openSection(page, 'Buoni regalo');
    await page.locator('#btn-voucher-open-gv-1').click();
    await page.locator('#btn-voucher-use').click();
    const form = panel(page, 'Registra un uso');
    await form.getByLabel('Importo usato (€)').fill('60');
    await form.getByLabel('Per cosa').fill('Uscita in canoa');
    await form.getByRole('button', { name: 'Registra l’uso' }).click();
    await expect(form.getByText('Non puoi usare più di quanto resta sul buono.')).toBeVisible();
    await form.getByLabel('Importo usato (€)').fill('15');
    await form.getByRole('button', { name: 'Registra l’uso' }).click();
    await expect(toast(page, /Uso di 15,00\s€ registrato sul buono BR-2026-001\./)).toBeVisible();
    await expect
      .poll(async () => (await drive(page)).giftVouchers[0].uses, { timeout: 15_000 })
      .toMatchObject([{ amount: 15, description: 'Uscita in canoa' }]);

    await page.getByRole('button', { name: /^Togli l’uso del / }).click();
    await expect.poll(async () => (await drive(page)).giftVouchers[0].uses.length, { timeout: 15_000 }).toBe(0);
    await toast(page, /Uso di 15,00\s€ tolto dal buono/)
      .getByRole('button', { name: 'Annulla' })
      .click();
    await expect.poll(async () => (await drive(page)).giftVouchers[0].uses.length, { timeout: 15_000 }).toBe(1);
  });

  test('il credito precedente del socio diventa un buono «Credito precedente»', async ({ page }) => {
    await start(page, [], (db) => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const m = (db as any).members.find((x: { id: string }) => x.id === 'm5');
      m.voucherBalance = 25;
    });
    await openSection(page, 'Buoni regalo');
    await expect(page.getByTestId('vouchers-list')).toContainText('Credito precedente');
    await expect(page.getByTestId('vouchers-list')).toContainText('Socio 5');
  });

  test('dalla scheda del socio: «Vedi i buoni regalo» apre i buoni con il suo nome', async ({ page }) => {
    await start(page, [
      voucher(),
      voucher({
        id: 'gv-2',
        code: 'BR-2026-002',
        progressive: 2,
        beneficiaryMemberId: 'm9',
        beneficiaryName: 'Socio 9',
      }),
    ]);
    await openSection(page, 'Soci');
    await page.getByRole('searchbox').first().fill('Socio 0');
    await page
      .getByRole('button', { name: /Socio 0/ })
      .first()
      .click();
    await page.locator('#btn-member-open-vouchers').click();
    await expect(page.getByRole('heading', { level: 1, name: 'Buoni regalo' })).toBeVisible();
    await expect(page.locator('#input-vouchers-search')).toHaveValue('Socio 0');
    await expect(page.getByTestId('vouchers-list')).toContainText('BR-2026-001');
    await expect(page.getByTestId('vouchers-list')).not.toContainText('BR-2026-002');
  });
});

test.describe('Immagine del buono', () => {
  test('modello con anteprima, salvato con «Annulla»; PNG e PDF col codice del buono', async ({ page }) => {
    await start(page, [voucher()]);
    await openSection(page, 'Buoni regalo');
    await page.getByRole('button', { name: 'Altro' }).click();
    await page.getByRole('menuitem', { name: 'Immagine del buono' }).click();
    const designer = panel(page, 'Immagine del buono regalo');
    await expect(designer.locator('#voucher-designer-preview')).toBeVisible();
    await designer.getByRole('textbox', { name: 'Titolo' }).fill('Buono speciale');
    await designer.getByRole('combobox', { name: 'Campo da sistemare' }).selectOption('beneficiary');
    await designer.locator('#input-voucher-field-size').fill('30');
    await designer.getByRole('button', { name: 'Salva il modello' }).click();
    await expect(toast(page, 'Modello del buono salvato.')).toBeVisible();
    await expect
      .poll(async () => (await drive(page)).profile.giftVoucherTemplate?.titleText, { timeout: 15_000 })
      .toBe('Buono speciale');
    const tpl = (await drive(page)).profile.giftVoucherTemplate;
    expect(tpl.fields.find((f: { id: string }) => f.id === 'beneficiary').fontSize).toBe(30);

    await page.locator('#btn-voucher-open-gv-1').click();
    const [png] = await Promise.all([page.waitForEvent('download'), page.locator('#btn-voucher-png').click()]);
    expect(png.suggestedFilename()).toBe('Buono_regalo_BR-2026-001.png');
    const [pdf] = await Promise.all([page.waitForEvent('download'), page.locator('#btn-voucher-pdf').click()]);
    expect(pdf.suggestedFilename()).toBe('Buono_regalo_BR-2026-001.pdf');
  });
});

test.describe('Avvisi e telefono', () => {
  test('credito in scadenza: avviso in «Oggi»', async ({ page }) => {
    const expiry = iso(10);
    await start(page, [voucher({ expiryDate: expiry })]);
    await openSection(page, 'Oggi');
    await expect(
      page.getByRole('button', { name: new RegExp(`Buono regalo BR-2026-001 in scadenza ${display(expiry)}`) }),
    ).toBeVisible();
  });

  test('telefono 390 px: pagina e nuovo buono senza scorrimento orizzontale; axe', async ({ page }) => {
    await start(page, [
      voucher(),
      voucher({
        id: 'gv-2',
        code: 'BR-2026-002',
        progressive: 2,
        beneficiaryMemberId: undefined,
        beneficiaryName: 'Un nome molto lungo di chi non è ancora socio',
      }),
    ]);
    await openSection(page, 'Buoni regalo');
    await page.setViewportSize({ width: 390, height: 844 });
    await expect(page.getByTestId('vouchers-list')).toContainText('BR-2026-002');
    const width = await page.evaluate(() => document.documentElement.scrollWidth);
    expect(width).toBeLessThanOrEqual(390);
    await expectNoAxeViolations(page, 'main');
    await page.locator('#btn-vouchers-new').click();
    await expect(panel(page, 'Nuovo buono regalo')).toBeVisible();
    await expectNoAxeViolations(page, 'dialog[open]');
  });
});
