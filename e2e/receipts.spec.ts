// Test delle ricevute (valide per la detrazione 730): registro, PDF su Drive, annullamento.
// SE UN TEST FALLISCE: il registro delle ricevute o i PDF su Drive possono risultare sbagliati.
// Non disattivare il test: correggi la modifica.
import { expect, test } from '@playwright/test';
import {
  driveReceipts,
  driveUploads,
  expectDriveIntact,
  login,
  openApp,
  openFirstMemberReceipt,
  receiptDownloadButton,
  waitDriveLoaded,
} from './helpers';

test.describe('Ricevute', () => {
  test('emissione e ristampa: una sola ricevuta nel registro e un solo PDF su Drive', async ({ page }) => {
    await openApp(page);
    await login(page);
    await waitDriveLoaded(page);
    await openFirstMemberReceipt(page);

    const firstDownload = page.waitForEvent('download');
    await receiptDownloadButton(page).click();
    await firstDownload;
    await expect.poll(async () => (await driveReceipts(page)).find((r) => r.driveFileId)?.driveFileId, { timeout: 15_000 }).toBe('file1');

    // Ristampa della stessa ricevuta (eventuale avviso di duplicato confermato)
    const secondDownload = page.waitForEvent('download');
    await receiptDownloadButton(page).click();
    const confirmDuplicate = page.getByRole('button', { name: /Conferma ed Emetti comunque|Scarica comunque/ });
    if (await confirmDuplicate.first().isVisible({ timeout: 1000 }).catch(() => false)) await confirmDuplicate.first().click();
    await secondDownload;
    await expect.poll(async () => (await driveUploads(page)).length, { timeout: 15_000 }).toBe(2);

    const uploads = await driveUploads(page);
    expect(uploads[1], 'la ristampa deve aggiornare il PDF esistente, non crearne uno nuovo').toMatchObject({ id: 'file1', existing: true });
    await expect.poll(async () => (await driveReceipts(page)).length, { timeout: 15_000 }).toBe(1);
    await expectDriveIntact(page);
  });

  test('ricevuta annullata mentre il PDF si sta caricando: resta annullata', async ({ page }) => {
    await openApp(page, 'uploadDelay=8000');
    await login(page);
    await waitDriveLoaded(page);
    await openFirstMemberReceipt(page);
    const download = page.waitForEvent('download');
    await receiptDownloadButton(page).click();
    await download;
    await page.getByRole('button', { name: 'Chiudi', exact: true }).click();

    // Annullamento dal registro prima che il caricamento del PDF finisca
    await page.getByRole('button', { name: 'Ricevute', exact: true }).first().click();
    await page.getByRole('button', { name: /Altre azioni per la ricevuta/ }).first().click();
    await page.getByRole('menuitem', { name: 'Annulla ricevuta' }).click();
    await page.locator('#input-receipt-cancel-reason').fill('Importo errato');
    await page.locator('#btn-receipt-cancel-confirm').click();

    // Fine caricamento: il collegamento al PDF arriva, l'annullamento NON viene perso
    await expect.poll(async () => (await driveReceipts(page))[0]?.driveFileId, { timeout: 20_000 }).toBe('file1');
    const [receipt] = await driveReceipts(page);
    expect(receipt.status).toBe('annullata');
    expect(receipt.cancelReason).toBe('Importo errato');
    await expectDriveIntact(page);
  });
});
