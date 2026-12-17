// Pacchetto D-4: pagina Gadget e ordini (2b-12), Impostazioni › Dati associazione e Azzera gestionale (2b-13a),
// sul finto Google Drive.
// SE UN TEST FALLISCE: una di queste funzioni non fa più quello che l'utente ha chiesto. Correggi la modifica, non il test.
import { expect, test, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { login, openApp, setDriveDb, waitDriveLoaded } from './helpers';

const PHONE = { width: 390, height: 844 };
const nav = (p: Page) => p.getByRole('navigation', { name: 'Navigazione principale' });
const toast = (p: Page, text: string | RegExp) => p.getByRole('status').filter({ hasText: text });
const panel = (p: Page, name: string) => p.getByRole('dialog', { name, exact: true });
const drive = (p: Page) => p.evaluate(() => JSON.parse((window as any).__drive.content));
const driveLog = (p: Page) => p.evaluate(() => ((window as any).__drive.log || []).map((l: any) => l.op));
const searchBox = (p: Page) => p.getByRole('combobox', { name: 'Cerca una funzione' });

const today = new Date();
const iso = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const display = (d: Date) => iso(d).split('-').reverse().join('/');

async function expectNoAxeViolations(page: Page, selector: string) {
  const results = await new AxeBuilder({ page })
    .include(selector)
    .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
    .analyze();
  expect(results.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)).toEqual([]);
}

async function expectNoHorizontalScroll(page: Page) {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
}

async function start(page: Page, section: string) {
  await openApp(page);
  await setDriveDb(
    page,
    new Function(
      'db',
      `db.members[0].childName = 'Luca Verdi';
       db.members[0].parentName = 'Anna Verdi';
       db.members[0].parentEmail = 'anna.verdi@example.org';
       db.members[0].parentPhone = '333 7654321';
       db.gadgets = [{ id: 'g1', name: 'Maglietta', category: 'abbigliamento', unitPrice: 15, variants: 'S, M, L', stockCount: 10 }];
       db.gadgetOrders = [{ id: 'o-old', date: '${iso(today)}', childName: 'Marta Bianchi', parentName: 'Paolo Bianchi',
          parentEmail: 'paolo@example.org', parentPhone: '', gadgetId: 'g1', gadgetName: 'Maglietta', variant: 'S',
          quantity: 1, unitPrice: 15, totalPrice: 15, isPaid: false, isDelivered: false, paymentMethod: 'Bonifico',
          confirmationEmailSent: false, notes: '' }];`,
    ) as (db: any) => void,
  );
  await login(page);
  await waitDriveLoaded(page);
  // Il pulsante può avere un numero accanto (es. «Gadget e ordini 1»).
  await nav(page)
    .getByRole('button', { name: new RegExp(`^${section}( \\d+)?$`) })
    .click();
}

test.describe('Gadget e ordini (computer)', () => {
  test('nuovo ordine pagato: socio cercato per nome, entrata in Cassa; caselle ed email sulla riga', async ({
    page,
  }) => {
    await start(page, 'Gadget e ordini');
    await expect(page.getByTestId('gadgets-summary')).toHaveText(
      '1 ordine · 1 da consegnare · Incassati 0,00 €, da incassare 15,00 € · 1 email da inviare',
    );

    await page.locator('#btn-gadgets-new-order').click();
    const form = panel(page, 'Nuovo ordine');
    // Senza nome: l'errore compare sul campo.
    await form.locator('#btn-gadget-order-save').click();
    await expect(form).toContainText('Scrivi il nome');
    await form.locator('#input-gadget-order-member').fill('Luca Ver');
    await form.getByRole('option', { name: /Luca Verdi/ }).click();
    await expect(form.locator('#input-gadget-order-child')).toHaveValue('Luca Verdi');
    await expect(form.locator('#input-gadget-order-email')).toHaveValue('anna.verdi@example.org');
    await expect(form.locator('#input-gadget-order-phone')).toHaveValue('333 7654321');
    await form.locator('#input-gadget-order-variant').fill('M');
    await form.locator('#input-gadget-order-quantity').fill('2');
    await expect(form.getByTestId('gadget-order-total')).toHaveText('Totale 30,00 €');
    await form.locator('#check-gadget-order-paid').check();
    await expect(form.locator('#check-gadget-order-cash')).toBeChecked();
    await form.locator('#textarea-gadget-order-notes').fill('Ritira al campo');
    await form.locator('#btn-gadget-order-save').click();
    await expect(toast(page, 'Ordine di Luca Verdi registrato e incasso in Cassa')).toBeVisible();

    await expect.poll(async () => (await drive(page)).gadgetOrders.length, { timeout: 15_000 }).toBe(2);
    const db = await drive(page);
    const order = db.gadgetOrders.find((o: any) => o.childName === 'Luca Verdi');
    expect(order).toMatchObject({ quantity: 2, totalPrice: 30, isPaid: true, variant: 'M', notes: 'Ritira al campo' });
    expect(order.memberId).toBe(db.members[0].id);
    const tx = db.transactions.find((t: any) => t.gadgetOrderId === order.id);
    expect(tx).toMatchObject({ income: 30, category: 'Gadget', description: 'Gadget Maglietta (M) - Luca Verdi' });

    // Caselle sulla riga.
    const row = page.getByTestId(`gadget-order-${order.id}`);
    await expect(row).toContainText(display(today));
    await row.locator(`#check-gadget-delivered-${order.id}`).check();
    await expect
      .poll(async () => (await drive(page)).gadgetOrders.find((o: any) => o.id === order.id).isDelivered, {
        timeout: 15_000,
      })
      .toBe(true);

    // «Email»: link già scritto; cliccando si segna come inviata.
    const email = row.locator(`#btn-gadget-email-${order.id}`);
    await expect(email).toHaveAttribute('href', /^mailto:anna\.verdi(@|%40)example\.org\?subject=/);
    await email.evaluate((a) => a.addEventListener('click', (e) => e.preventDefault()));
    await email.click();
    await expect(row.locator(`#check-gadget-email-${order.id}`)).toBeChecked();
    await expect
      .poll(async () => (await drive(page)).gadgetOrders.find((o: any) => o.id === order.id).confirmationEmailSent, {
        timeout: 15_000,
      })
      .toBe(true);
  });

  test("elimina subito con «Annulla»: l'ordine torna al suo posto e il movimento di Cassa torna collegato", async ({
    page,
  }) => {
    await start(page, 'Gadget e ordini');
    await page.locator('#btn-gadgets-new-order').click();
    const form = panel(page, 'Nuovo ordine');
    await form.locator('#input-gadget-order-child').fill('Piero Neri');
    await form.locator('#check-gadget-order-paid').check();
    await form.locator('#btn-gadget-order-save').click();
    await expect.poll(async () => (await drive(page)).gadgetOrders.length, { timeout: 15_000 }).toBe(2);
    const id = (await drive(page)).gadgetOrders[0].id;

    await page.getByRole('button', { name: "Altre azioni per l'ordine di Piero Neri" }).click();
    await page.getByRole('menuitem', { name: 'Elimina' }).click();
    const done = toast(page, 'Ordine di Piero Neri eliminato');
    await expect(done).toBeVisible();
    await expect(page.getByTestId(`gadget-order-${id}`)).toHaveCount(0);
    await expect
      .poll(async () => (await drive(page)).transactions.filter((t: any) => t.gadgetOrderId === id).length, {
        timeout: 15_000,
      })
      .toBe(0);

    await done.getByRole('button', { name: 'Annulla' }).click();
    await expect(page.getByTestId(`gadget-order-${id}`)).toBeVisible();
    await expect
      .poll(
        async () => {
          const db = await drive(page);
          return [
            db.gadgetOrders.map((o: any) => o.id)[0],
            db.transactions.filter((t: any) => t.gadgetOrderId === id).length,
          ];
        },
        { timeout: 15_000 },
      )
      .toEqual([id, 1]);
  });

  test("importa da CSV (righe d'esempio saltate), filtro e ricerca; la ricerca «nuovo ordine» apre il pannello", async ({
    page,
  }) => {
    await start(page, 'Gadget e ordini');
    await page.getByRole('button', { name: 'Altro', exact: true }).click();
    const csv = [
      'Data;Nome;Genitore;Email;Telefono;Articolo;Variante;Quantità;Prezzo;Pagato;Consegnato;Metodo;Note',
      '01/05/2027;Esempio Mario;;;;Maglietta;M;1;15;SI;NO;Bonifico;',
      '02/05/2027;Giulia Gialli;Rita Gialli;rita@example.org;;Felpa;L;1;30;NO;NO;Contanti;',
    ].join('\n');
    const [chooser] = await Promise.all([
      page.waitForEvent('filechooser'),
      page.getByRole('menuitem', { name: 'Importa da Excel o CSV' }).click(),
    ]);
    await chooser.setFiles({ name: 'ordini.csv', mimeType: 'text/csv', buffer: Buffer.from(csv) });
    await expect(toast(page, '1 ordine importato')).toBeVisible();
    await expect
      .poll(async () => (await drive(page)).gadgetOrders.map((o: any) => o.childName), { timeout: 15_000 })
      .toEqual(['Giulia Gialli', 'Marta Bianchi']);

    const list = page.getByTestId('gadgets-orders');
    await page.locator('#input-gadgets-search').fill('felpa');
    await expect(list.getByRole('listitem')).toHaveCount(1);
    await expect(list).toContainText('Giulia Gialli');
    await page.locator('#input-gadgets-search').fill('');
    await page.locator('#select-gadgets-filter').selectOption('UNPAID');
    await expect(list.getByRole('listitem')).toHaveCount(2);

    await searchBox(page).fill('Registra ordine gadget');
    await searchBox(page).press('Enter');
    await expect(panel(page, 'Nuovo ordine')).toBeVisible();
  });
});

test.describe('Gadget e ordini (telefono)', () => {
  test('pagina e pannello leggibili a 390 px, senza errori di accessibilità', async ({ page }) => {
    await start(page, 'Gadget e ordini');
    await page.setViewportSize(PHONE);
    await expect(page.getByTestId('gadget-order-o-old')).toBeVisible();
    await expectNoHorizontalScroll(page);
    await expectNoAxeViolations(page, 'main');
    await page.locator('#btn-gadgets-new-order').click();
    await expect(panel(page, 'Nuovo ordine')).toBeVisible();
    await expectNoAxeViolations(page, 'dialog[open]');
  });
});

test.describe('Dati associazione e Azzera gestionale', () => {
  test("salva solo i campi cambiati; nome obbligatorio; «Cambia l'anno» e configurazione guidata", async ({ page }) => {
    await start(page, 'Dati associazione');
    const before = (await drive(page)).profile;
    const name = page.locator('#input-association-name');
    await expect(name).toHaveValue(before.name);

    await name.fill('');
    await page.locator('#btn-association-save').click();
    await expect(page.getByTestId('association-form')).toContainText("Scrivi il nome dell'associazione");
    await expect(name).toBeFocused();
    await name.fill(before.name);
    // Anche il codice fiscale è obbligatorio (nei dati di prova è vuoto).
    await page.locator('#input-association-fiscal-code').fill('90000000000');

    await page.locator('#input-association-phone').fill('0585 123456');
    await page.locator('#input-association-iban').fill('it60 x054 2811 1010 0000 0123 456');
    await page.locator('#btn-association-save').click();
    await expect(toast(page, "Dati dell'associazione salvati")).toBeVisible();
    await expect.poll(async () => (await drive(page)).profile.phone, { timeout: 15_000 }).toBe('0585 123456');
    const after = (await drive(page)).profile;
    expect(after.iban).toBe('IT60X0542811101000000123456');
    expect(after.name).toBe(before.name);
    expect(after.fiscalCode).toBe('90000000000');
    expect(after.activeYear).toBe(before.activeYear);

    await page.locator('#btn-association-year').click();
    await expect(page.locator(`#btn-header-select-year-${before.activeYear}`)).toBeVisible();
    // Il fuoco va sull'anno attivo: Esc chiude il menu.
    await expect(page.locator(`#btn-header-select-year-${before.activeYear}`)).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(page.locator(`#btn-header-select-year-${before.activeYear}`)).toBeHidden();

    await page.locator('#btn-association-wizard').click();
    await expect(page.getByRole('dialog', { name: 'Configurazione guidata' })).toBeVisible();
  });

  test('pagina Dati associazione a 390 px senza errori di accessibilità', async ({ page }) => {
    await start(page, 'Dati associazione');
    await page.setViewportSize(PHONE);
    await expect(page.getByTestId('association-form')).toBeVisible();
    await expectNoHorizontalScroll(page);
    await expectNoAxeViolations(page, 'main');
  });

  test('Azzera: «Annulla» non tocca niente; la conferma salva una copia e azzera tutto', async ({ page }) => {
    await start(page, 'Azzera gestionale');
    await expect(page.getByTestId('reset-section')).toContainText("Anche il nome e i dati dell'associazione");
    await page.locator('#btn-reset-open').click();
    const confirm = page.getByRole('dialog', { name: 'Azzerare tutto il gestionale?' });
    await confirm.getByRole('button', { name: 'Annulla' }).click();
    await expect(confirm).toBeHidden();
    expect((await drive(page)).gadgetOrders.length).toBe(1);

    await page.locator('#btn-reset-open').click();
    await confirm.getByRole('button', { name: 'Azzera tutto' }).click();
    await expect
      .poll(
        async () => {
          const db = await drive(page);
          return [db.gadgetOrders.length, db.members.length, db.gadgets.length];
        },
        { timeout: 15_000 },
      )
      .toEqual([0, 0, 0]);
    expect(await driveLog(page)).toContain('BACKUP:pre-overwrite');
  });
});
