import { test, expect, type Page } from '@playwright/test';

// Redesign tappa 1b — Componenti comuni provati nel browser vero, sulla galleria
// di prova (e2e/gallery/, esiste solo nei test e non entra nel sito pubblicato).

const GALLERY = '/e2e/gallery/index.html';

async function openGallery(page: Page) {
  await page.goto(GALLERY);
  await expect(page.getByRole('heading', { name: 'Galleria componenti' })).toBeVisible();
}

test.describe('Stili reali', () => {
  test('il pulsante primario è verde accento con angoli da 8 px', async ({ page }) => {
    await openGallery(page);
    const btn = page.getByTestId('buttons').getByRole('button', { name: 'Salva movimento' });
    const style = await btn.evaluate((el) => {
      const s = getComputedStyle(el);
      return { bg: s.backgroundColor, color: s.color, radius: s.borderTopLeftRadius, transition: s.transitionDuration };
    });
    expect(style.bg).toBe('rgb(4, 120, 87)');
    expect(style.color).toBe('rgb(255, 255, 255)');
    expect(style.radius).toBe('8px');
    expect(style.transition).toBe('0.15s');
  });

  test('riduci movimento: nessuna transizione', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await openGallery(page);
    const btn = page.getByTestId('buttons').getByRole('button', { name: 'Salva movimento' });
    expect(await btn.evaluate((el) => getComputedStyle(el).transitionDuration)).toBe('0s');
  });
});

test.describe('SidePanel', () => {
  test('si apre, Esc chiude e il focus torna al pulsante; Chiudi chiude', async ({ page }) => {
    await openGallery(page);
    const opener = page.getByRole('button', { name: 'Apri pannello' });
    await opener.click();
    const panel = page.getByRole('dialog', { name: 'Guida della pagina' });
    await expect(panel).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(panel).toBeHidden();
    await expect(opener).toBeFocused();

    await opener.click();
    await expect(panel).toBeVisible();
    await panel.getByRole('button', { name: 'Chiudi' }).click();
    await expect(panel).toBeHidden();
    await expect(opener).toBeFocused();
  });
});

test.describe('ConfirmDialog', () => {
  test('il focus parte da Annulla: Invio subito annulla, non elimina', async ({ page }) => {
    await openGallery(page);
    const section = page.getByTestId('confirm');
    await section.getByRole('button', { name: 'Elimina movimento' }).click();
    const dialog = page.getByRole('dialog', { name: 'Eliminare il movimento?' });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole('button', { name: 'Annulla' })).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(dialog).toBeHidden();
    await expect(section.getByText('annullato: 1')).toBeVisible();
    await expect(section.getByText('confermato: 0')).toBeVisible();
    await expect(section.getByRole('button', { name: 'Elimina movimento' })).toBeFocused();
  });

  test('conferma: pulsante rosso, chiama onConfirm; Esc annulla', async ({ page }) => {
    await openGallery(page);
    const section = page.getByTestId('confirm');
    await section.getByRole('button', { name: 'Elimina movimento' }).click();
    const dialog = page.getByRole('dialog', { name: 'Eliminare il movimento?' });
    const confirm = dialog.getByRole('button', { name: 'Elimina movimento' });
    expect(await confirm.evaluate((el) => getComputedStyle(el).backgroundColor)).toBe('rgb(185, 28, 28)');
    await confirm.click();
    await expect(dialog).toBeHidden();
    await expect(section.getByText('confermato: 1')).toBeVisible();

    await section.getByRole('button', { name: 'Elimina movimento' }).click();
    await expect(dialog).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await expect(section.getByText('annullato: 1')).toBeVisible();
    await expect(section.getByText('confermato: 1')).toBeVisible();
  });
});

test.describe('MoreMenu', () => {
  test('tastiera: frecce saltano le voci disabilitate e girano in cerchio, Invio sceglie', async ({ page }) => {
    await openGallery(page);
    const section = page.getByTestId('more');
    const trigger = section.getByRole('button', { name: 'Altro' });
    await expect(trigger).toHaveAttribute('aria-haspopup', 'menu');
    await expect(trigger).toHaveAttribute('aria-expanded', 'false');
    await trigger.click();
    await expect(trigger).toHaveAttribute('aria-expanded', 'true');
    const menu = page.getByRole('menu');
    await expect(menu.getByRole('menuitem')).toHaveCount(3);

    const esporta = menu.getByRole('menuitem', { name: 'Esporta' });
    const elimina = menu.getByRole('menuitem', { name: 'Elimina' });
    await expect(esporta).toBeFocused();
    await page.keyboard.press('ArrowDown');
    await expect(elimina).toBeFocused(); // "Archivia" è disabilitata e viene saltata
    await page.keyboard.press('ArrowDown');
    await expect(esporta).toBeFocused(); // in cerchio
    await page.keyboard.press('ArrowUp');
    await expect(elimina).toBeFocused();
    await page.keyboard.press('Home');
    await expect(esporta).toBeFocused();
    await page.keyboard.press('End');
    await expect(elimina).toBeFocused();
    await page.keyboard.press('Home');
    await page.keyboard.press('Enter');
    await expect(menu).toBeHidden();
    await expect(section.getByText('scelta: esporta')).toBeVisible();
    await expect(trigger).toBeFocused();
  });

  test('Esc chiude e rimette il focus sul pulsante; clic fuori chiude; voce danger in rosso', async ({ page }) => {
    await openGallery(page);
    const section = page.getByTestId('more');
    const trigger = section.getByRole('button', { name: 'Altro' });
    await trigger.click();
    const menu = page.getByRole('menu');
    await expect(menu).toBeVisible();
    expect(await menu.getByRole('menuitem', { name: 'Elimina' }).evaluate((el) => getComputedStyle(el).color)).toBe(
      'rgb(185, 28, 28)',
    );
    await expect(menu.getByRole('menuitem', { name: 'Archivia' })).toHaveAttribute('aria-disabled', 'true');
    await page.keyboard.press('Escape');
    await expect(menu).toBeHidden();
    await expect(trigger).toBeFocused();
    await expect(trigger).toHaveAttribute('aria-expanded', 'false');

    await trigger.click();
    await expect(menu).toBeVisible();
    await page.getByRole('heading', { name: 'Galleria componenti' }).click();
    await expect(menu).toBeHidden();
    await expect(section.getByText('scelta: nessuna')).toBeVisible();
  });

  test('clic su una voce disabilitata non fa nulla', async ({ page }) => {
    await openGallery(page);
    const section = page.getByTestId('more');
    await section.getByRole('button', { name: 'Altro' }).click();
    await page.getByRole('menuitem', { name: 'Archivia' }).click({ force: true });
    await expect(page.getByRole('menu')).toBeVisible();
    await expect(section.getByText('scelta: nessuna')).toBeVisible();
  });
});

test.describe('Toast', () => {
  // Nella galleria i messaggi durano 1,5 s (nell'app: TOAST_DEFAULT_MS = 5 s).
  test('Annulla chiama l\'undo del messaggio e lo chiude', async ({ page }) => {
    await openGallery(page);
    const section = page.getByTestId('toast');
    const region = page.getByRole('status');
    await expect(region).toHaveAttribute('aria-live', 'polite');
    await section.getByRole('button', { name: 'Registra incasso' }).click();
    await expect(region.getByText('Incasso registrato')).toBeVisible();
    await region.getByRole('button', { name: 'Annulla' }).click();
    await expect(section.getByText('annullati: incasso')).toBeVisible();
    await expect(region.getByText('Incasso registrato')).toBeHidden();
  });

  test('due messaggi di fila: si vede solo l\'ultimo e Annulla annulla solo quello', async ({ page }) => {
    await openGallery(page);
    const section = page.getByTestId('toast');
    const region = page.getByRole('status');
    await section.getByRole('button', { name: 'Registra incasso' }).click();
    await section.getByRole('button', { name: 'Registra spesa' }).click();
    await expect(region.getByText('Spesa registrata')).toBeVisible();
    await expect(region.getByText('Incasso registrato')).toBeHidden();
    await region.getByRole('button', { name: 'Annulla' }).click();
    await expect(section.getByText('annullati: spesa')).toBeVisible();
    await expect(section.getByText('annullati: incasso')).toBeHidden();
  });

  test('si chiude da solo dopo la durata indicata', async ({ page }) => {
    await openGallery(page);
    const section = page.getByTestId('toast');
    const region = page.getByRole('status');
    await section.getByRole('button', { name: 'Registra incasso' }).click();
    await expect(region.getByText('Incasso registrato')).toBeVisible();
    await page.waitForTimeout(500);
    await expect(region.getByText('Incasso registrato')).toBeVisible();
    await page.waitForTimeout(2000);
    await expect(region.getByText('Incasso registrato')).toBeHidden({ timeout: 1 });
    await expect(section.getByText('annullati: nessuno')).toBeVisible();
  });

  test('un messaggio nuovo riparte da capo: il timer del precedente non lo chiude', async ({ page }) => {
    await openGallery(page);
    const section = page.getByTestId('toast');
    const region = page.getByRole('status');
    await section.getByRole('button', { name: 'Registra incasso' }).click();
    await page.waitForTimeout(1000);
    await section.getByRole('button', { name: 'Registra spesa' }).click();
    await page.waitForTimeout(900); // 1,9 s dal primo: il suo timer è già scaduto
    await expect(region.getByText('Spesa registrata')).toBeVisible();
  });
});
