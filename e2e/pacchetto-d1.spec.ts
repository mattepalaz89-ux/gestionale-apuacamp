// Pacchetto D-1: iscrizioni automatiche dal Modulo Google, pagina Ricevute con "Nuova ricevuta", gadget modificabili
// (finto Google Drive e finti Moduli Google in window.__forms).
// SE UN TEST FALLISCE: una di queste funzioni non fa più quello che l'utente ha chiesto. Correggi la modifica, non il test.
import { expect, test, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { login, openApp, receiptDownloadButton, setDriveDb, waitDriveLoaded } from './helpers';

const PHONE = { width: 390, height: 844 };
const nav = (p: Page) => p.getByRole('navigation', { name: 'Navigazione principale' });
const toast = (p: Page, text: string | RegExp) => p.getByRole('status').filter({ hasText: text });
const panel = (p: Page, name: string) => p.getByRole('dialog', { name, exact: true });
const drive = (p: Page) => p.evaluate(() => JSON.parse((window as any).__drive.content));

async function expectNoAxeViolations(page: Page, selector: string) {
  const results = await new AxeBuilder({ page })
    .include(selector)
    .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
    .analyze();
  expect(results.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)).toEqual([]);
}

test.describe('Iscrizioni dal Modulo Google (computer)', () => {
  test('arrivano da sole senza doppioni; chi è stato ritirato non torna con "Sincronizza risposte"', async ({ page }) => {
    await openApp(page);
    await setDriveDb(page, (db: any) => {
      db.events = [
        {
          id: 'ev-f', name: 'Campo Form', category: 'rifugio', date: '2099-07-01', endDate: '2099-07-05',
          location: 'Rifugio', memberPrice: 100, nonMemberPrice: 120, status: 'aperto', googleFormId: 'form-1',
        },
      ];
      db.bookings = [];
    });
    await page.evaluate(() => {
      (window as any).__forms = {
        'form-1': [
          { _responseId: 'r1', 'Nome e cognome bimbo': 'Lia Bianchi', 'Nome genitore': 'Paolo Bianchi', 'Email genitore': 'p@example.org' },
          { _responseId: 'r2', 'Nome e cognome bimbo': 'Socio 3', 'Email genitore': 'g@example.com' },
          { _responseId: 'r3', 'Nome e cognome bimbo': 'lia  bianchi', 'Email genitore': 'p@example.org' },
        ],
      };
    });
    await login(page);
    await waitDriveLoaded(page);

    await expect(toast(page, '2 nuove iscrizioni dal Modulo Google (Campo Form)')).toBeVisible({ timeout: 15_000 });
    await expect
      .poll(async () => (await drive(page)).bookings.map((b: any) => `${b.id}:${b.memberId ?? ''}`), { timeout: 15_000 })
      .toEqual(['bk-form-ev-f-r1:', 'bk-form-ev-f-r2:m3']);

    await nav(page).getByRole('button', { name: 'Eventi e iscrizioni' }).click();
    const participants = page.getByTestId('events-participants');
    await expect(participants.getByRole('button', { name: 'Lia Bianchi', exact: true })).toBeVisible();
    await expect(participants.getByRole('button', { name: 'Socio 3', exact: true })).toBeVisible();

    await page.getByRole('button', { name: 'Altre azioni per Lia Bianchi' }).click();
    await page.getByRole('menuitem', { name: 'Ritira iscrizione' }).click();
    await expect.poll(async () => (await drive(page)).bookings.length, { timeout: 15_000 }).toBe(1);

    await page.getByTestId('events-header').getByRole('button', { name: 'Altro' }).click();
    await page.getByRole('menuitem', { name: 'Sincronizza risposte del modulo' }).click();
    await expect(page.getByText(/Sincronizzazione Google Form completata: 0 nuove iscrizioni/)).toBeVisible();
    const db = await drive(page);
    expect(db.bookings.map((b: any) => b.id)).toEqual(['bk-form-ev-f-r2']);
    expect(db.events[0].formResponseIds).toEqual(['r1', 'r2', 'r3']);
  });
});

async function startOnReceipts(page: Page) {
  await openApp(page);
  await setDriveDb(page, (db: any) => {
    db.receipts = [
      {
        id: 'rc-1', year: 2027, progressive: 1, number: '1/2027', issueDate: '2027-02-01', status: 'emessa',
        payerName: 'Genitore Prova', participantName: 'Socio 0', memberId: 'm0', description: 'Tessera 2027',
        amount: 50, paymentMethod: 'Bonifico',
      },
    ];
    db.transactions = [
      {
        id: 'tx-inc', date: '2027-03-01', category: 'Quote eventi', income: 80, expense: null, method: 'Bonifico',
        description: 'Quota campo Lia', relatedMemberName: 'Lia Bianchi',
      },
    ];
  });
  await login(page);
  await waitDriveLoaded(page);
  await nav(page).getByRole('button', { name: 'Ricevute', exact: true }).click();
  await expect(page.getByTestId('receipts-header')).toBeVisible();
}

test.describe('Ricevute (computer)', () => {
  test('registro, annullamento con motivo e "Annulla" che la rimette emessa; axe', async ({ page }) => {
    await startOnReceipts(page);
    await expect(page.getByTestId('receipts-summary')).toHaveText('1 emessa · 0 annullate · Totale emesso: 50,00 €');
    await expect(page.getByTestId('receipt-row-rc-1')).toContainText('01/02/2027');
    await expectNoAxeViolations(page, 'main');

    await page.getByRole('button', { name: 'Altre azioni per la ricevuta 1/2027' }).click();
    await page.getByRole('menuitem', { name: 'Annulla ricevuta' }).click();
    const cancel = panel(page, 'Annulla la ricevuta 1/2027');
    await cancel.locator('#btn-receipt-cancel-confirm').click();
    await expect(cancel).toContainText("Scrivi il motivo dell'annullamento");
    await expect(cancel.locator('#input-receipt-cancel-reason')).toBeFocused();
    await cancel.locator('#input-receipt-cancel-reason').fill('Importo errato');
    await cancel.locator('#btn-receipt-cancel-confirm').click();
    await expect(page.getByTestId('receipt-row-rc-1')).toContainText('Motivo: Importo errato');
    await expect.poll(async () => (await drive(page)).receipts[0].status, { timeout: 15_000 }).toBe('annullata');

    await toast(page, 'Ricevuta 1/2027 annullata').getByRole('button', { name: 'Annulla' }).click();
    await expect.poll(async () => (await drive(page)).receipts[0].status, { timeout: 15_000 }).toBe('emessa');
    const [restored] = (await drive(page)).receipts;
    expect(restored.cancelReason).toBeUndefined();
  });

  test('"Nuova ricevuta" per un socio o da un incasso in cassa apre la finestra di emissione', async ({ page }) => {
    await startOnReceipts(page);
    await page.locator('#btn-receipts-new').click();
    const form = panel(page, 'Nuova ricevuta');
    await form.locator('#btn-receipt-new-open').click();
    await expect(form).toContainText('Scegli un socio');
    await form.getByRole('combobox').fill('socio 12');
    await form.getByRole('listbox', { name: 'Soci trovati' }).getByRole('option').first().click();
    await form.locator('#btn-receipt-new-open').click();
    await expect(receiptDownloadButton(page)).toBeVisible();
    await expect(page.getByText('Socio 12').first()).toBeVisible();
    await page.getByRole('button', { name: 'Chiudi', exact: true }).first().click();
    await expect(receiptDownloadButton(page)).toBeHidden();

    await page.locator('#btn-receipts-new').click();
    await form.getByRole('radio', { name: 'Incasso in cassa' }).check();
    await expect(form).toContainText('Quota campo Lia');
    await form.getByRole('radio', { name: /Quota campo Lia/ }).check();
    await form.locator('#btn-receipt-new-open').click();
    await expect(receiptDownloadButton(page)).toBeVisible();
  });
});

test.describe('Ricevute (telefono)', () => {
  test('lista senza tabella, nessuno scorrimento orizzontale; axe', async ({ page }) => {
    await startOnReceipts(page);
    await page.setViewportSize(PHONE);
    await expect(page.getByTestId('receipts-registry').locator('table')).toHaveCount(0);
    await expect(page.getByTestId('receipt-row-rc-1')).toContainText('Genitore Prova');
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow).toBeLessThanOrEqual(0);
    await expectNoAxeViolations(page, 'main');
  });
});

test.describe('Gadget (computer)', () => {
  test('modifica il prezzo di un articolo; eliminato torna con "Annulla"', async ({ page }) => {
    await openApp(page);
    await setDriveDb(page, (db: any) => {
      db.gadgets = [
        { id: 'g1', name: 'Felpa ASD', category: 'abbigliamento', unitPrice: 30, variants: 'S, M, L', stockCount: 5 },
        { id: 'g2', name: 'Borraccia', category: 'accessori', unitPrice: 8, variants: 'Unica', stockCount: 10 },
      ];
    });
    await login(page);
    await waitDriveLoaded(page);
    await nav(page).getByRole('button', { name: 'Gadget e ordini' }).click();

    await page.getByRole('button', { name: 'Modifica Felpa ASD' }).click();
    const edit = panel(page, 'Modifica Felpa ASD');
    await edit.locator('#input-gadget-price').fill('-3');
    await edit.locator('#btn-gadget-save').click();
    await expect(edit).toContainText('Scrivi un prezzo, anche 0');
    await edit.locator('#input-gadget-price').fill('32,50');
    await edit.locator('#btn-gadget-save').click();
    await expect(toast(page, 'Articolo Felpa ASD aggiornato')).toBeVisible();
    await expect.poll(async () => (await drive(page)).gadgets[0].unitPrice, { timeout: 15_000 }).toBe(32.5);

    await page.getByRole('button', { name: 'Modifica Felpa ASD' }).click();
    await edit.locator('#btn-gadget-delete').click();
    await expect.poll(async () => (await drive(page)).gadgets.map((g: any) => g.id), { timeout: 15_000 }).toEqual(['g2']);
    await toast(page, 'Articolo Felpa ASD eliminato').getByRole('button', { name: 'Annulla' }).click();
    await expect.poll(async () => (await drive(page)).gadgets.map((g: any) => g.id), { timeout: 15_000 }).toEqual(['g1', 'g2']);
  });
});
