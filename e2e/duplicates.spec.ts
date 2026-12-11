// FIX 9 — Controllo duplicati automatico, solo sui movimenti nuovi, finestra ±10 giorni, nessun pulsante di simulazione.
// SE UN TEST FALLISCE: un incasso registrato due volte potrebbe non essere segnalato, oppure la cassa
// potrebbe riempirsi di movimenti finti di prova. Non disattivare il test: correggi la modifica.
import { expect, test, type Page } from '@playwright/test';
import { expectDriveIntact, login, openApp, waitDriveLoaded } from './helpers';

async function setDriveDb(p: Page, patch: (db: any) => void) {
  await p.evaluate((fnSrc) => {
    const w = window as any;
    const db = JSON.parse(w.__drive.content);
    // eslint-disable-next-line no-new-func
    new Function('db', fnSrc)(db);
    w.__drive.content = JSON.stringify(db);
  }, `(${patch.toString()})(db)`);
}

function isoDaysAgo(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() - days);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

test.describe('Controllo movimenti duplicati', () => {
  test('un incasso uguale a uno di 9 giorni prima viene segnalato da solo; niente pulsanti di simulazione', async ({ page }) => {
    await openApp(page);
    const oldDate = isoDaysAgo(9);
    await page.evaluate((date) => ((window as any).__dupOldDate = date), oldDate);
    await setDriveDb(page, (db) => {
      db.transactions = [
        {
          id: 'tx-e2e-old',
          date: (window as any).__dupOldDate,
          category: 'Evento',
          income: 130,
          expense: null,
          method: 'Bonifico',
          description: 'Caparra Rifugio Mario Rossi',
        },
        ...(db.transactions || []),
      ];
    });
    await login(page);
    await waitDriveLoaded(page);

    await page.getByRole('button', { name: 'Cassa', exact: true }).first().click();
    await expect(page.locator('#btn-cashflow-add-transaction')).toBeVisible();
    await expect(page.getByRole('button', { name: /Simula Duplicati/ })).toHaveCount(0);

    // Aprendo la finestra dei duplicati senza movimenti nuovi: nessun controllo manuale né simulazione
    // Redesign 2b-2a: il comando sta nel menu "Altro" della testata, con lo stesso id.
    await page.getByTestId('cash-header').getByRole('button', { name: 'Altro' }).click();
    await page.locator('#btn-cashflow-open-duplicates-modal').click();
    await expect(page.locator('#duplicate-modal-title')).toBeVisible();
    await expect(page.locator('#btn-run-manual-full-duplicate-scan')).toHaveCount(0);
    await expect(page.locator('#btn-load-sample-duplicates')).toHaveCount(0);
    // Redesign 2b-2d: la finestra è un pannello laterale con "Chiudi".
    await page.getByRole('dialog', { name: 'Possibili movimenti doppi' }).getByRole('button', { name: 'Chiudi', exact: true }).click();

    // Nuovo incasso oggi, stessa persona e stesso importo: il controllo parte da solo
    await page.locator('#btn-cashflow-add-transaction').click();
    await page.locator('#input-cashflow-new-amount').fill('130');
    await page.getByLabel('Causale').fill('Saldo Rifugio Rossi Mario');
    await page.getByRole('dialog', { name: 'Registra incasso' }).getByRole('button', { name: 'Registra incasso' }).click();

    await expect(page.locator('#duplicate-modal-title')).toBeVisible();
    await expect(page.locator('body')).toContainText('Mario');
    await expect(page.locator('body')).toContainText('9 giorni');
    await expectDriveIntact(page);
  });
});
