// Test del FIX 6: una scheda alla volta, avviso se il browser non salva in locale, un solo backup al giorno.
// SE UN TEST FALLISCE: due schede potrebbero sovrascriversi a vicenda, oppure l'utente non verrebbe
// avvisato che i dati non restano sul dispositivo. Non disattivare il test: correggi la modifica.
import { expect, test } from '@playwright/test';
import { driveOps, driveReceipts, expectDriveIntact, login, openApp, openFirstMemberReceipt, receiptDownloadButton, saves, waitDriveLoaded } from './helpers';

test.describe('Più schede dello stesso browser', () => {
  test('la seconda scheda è in sola lettura finché non si preme "Usa questa scheda"', async ({ context }) => {
    const first = await context.newPage();
    await openApp(first);
    await login(first);
    await waitDriveLoaded(first);

    const second = await context.newPage();
    await second.goto('/');
    const secondOverlay = second.locator('#other-tab-overlay');
    await expect(secondOverlay).toBeVisible({ timeout: 10_000 });
    await expect(secondOverlay).toContainText("aperto in un'altra scheda");
    // la scheda in sola lettura non ha scritto nulla
    expect(await saves(second)).toEqual([]);

    await secondOverlay.getByRole('button', { name: 'Usa questa scheda' }).click();
    await expect(second.locator('#other-tab-overlay')).toBeHidden({ timeout: 15_000 });
    // la prima scheda ora è in sola lettura
    await expect(first.locator('#other-tab-overlay')).toBeVisible({ timeout: 10_000 });
    await expectDriveIntact(first);
  });

  test('ricaricare la pagina non la mette in sola lettura', async ({ page }) => {
    await openApp(page);
    await page.reload();
    await page.waitForTimeout(2500);
    await expect(page.locator('#other-tab-overlay')).toBeHidden();
  });
});

test.describe('Salvataggio sul dispositivo', () => {
  test('se il browser non riesce a salvare in locale compare un avviso, e Drive continua a funzionare', async ({ page }) => {
    await page.addInitScript(() => {
      IDBObjectStore.prototype.put = function () {
        throw new DOMException('Spazio esaurito', 'QuotaExceededError');
      };
    });
    await openApp(page);
    await login(page);
    await waitDriveLoaded(page);
    const banner = page.locator('#local-db-error-banner');
    await expect(banner).toBeVisible({ timeout: 10_000 });
    await expect(banner).toContainText('salvate solo su Google Drive');

    await page.getByRole('button', { name: /^Anagrafica Soci \d+$/ }).click();
    await page.getByRole('button', { name: /Pagata|Da pagare/ }).first().click();
    await expect.poll(async () => (await saves(page)).length, { timeout: 10_000 }).toBe(1);
    await expectDriveIntact(page);
  });

  test('il backup giornaliero su Drive viene fatto una sola volta', async ({ page }) => {
    // Emissione di una ricevuta: più salvataggi ravvicinati (socio, ricevuta, collegamento al PDF)
    // mentre la copia locale viene riscritta. Prima del FIX 6 la data del backup andava persa.
    await openApp(page);
    await login(page);
    await waitDriveLoaded(page);
    await openFirstMemberReceipt(page);
    const download = page.waitForEvent('download');
    await receiptDownloadButton(page).click();
    await download;
    await expect.poll(async () => (await driveReceipts(page))[0]?.driveFileId, { timeout: 15_000 }).toBe('file1');
    await page.getByRole('button', { name: 'Chiudi', exact: true }).click();
    await page.getByRole('button', { name: /Pagata|Da pagare/ }).first().click();
    await page.waitForTimeout(4000);
    const daily = (await driveOps(page)).filter((op) => op.startsWith('BACKUP:daily'));
    expect(daily, JSON.stringify(await driveOps(page))).toHaveLength(1);
  });
});
