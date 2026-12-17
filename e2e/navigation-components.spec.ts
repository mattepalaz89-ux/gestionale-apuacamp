import { test, expect, type Page } from '@playwright/test';

// Redesign tappa 2a — Componenti di navigazione provati nel browser vero, sulla galleria
// di prova (e2e/gallery/, esiste solo nei test e non entra nel sito pubblicato).

const GALLERY = '/e2e/gallery/index.html';

async function openGallery(page: Page) {
  await page.goto(GALLERY);
  await expect(page.getByRole('heading', { name: 'Galleria componenti' })).toBeVisible();
}

test.describe('Ricerca funzioni', () => {
  const box = (page: Page) => page.getByTestId('search').getByRole('combobox', { name: 'Cerca una funzione' });
  const list = (page: Page) => page.getByTestId('search').getByRole('listbox');

  test('"incasso" + Invio sceglie Registra incasso e svuota la casella', async ({ page }) => {
    await openGallery(page);
    await expect(page.getByTestId('search')).toContainText('scelta: nessuna');
    await box(page).fill('incasso');
    await expect(list(page).getByRole('option', { name: /Registra incasso/ })).toBeVisible();
    await expect(box(page)).toHaveAttribute('aria-expanded', 'true');
    await box(page).press('Enter');
    await expect(page.getByTestId('search')).toContainText('scelta: cassa/registra-incasso');
    await expect(box(page)).toHaveValue('');
    await expect(list(page)).toBeHidden();
  });

  test('senza accento trova lo stesso: "attivita" mostra Eventi e iscrizioni', async ({ page }) => {
    await openGallery(page);
    await box(page).fill('attivita');
    await expect(list(page).getByRole('option', { name: /^Eventi e iscrizioni/ })).toBeVisible();
  });

  test('le frecce spostano la voce attiva, Esc svuota e chiude', async ({ page }) => {
    await openGallery(page);
    await box(page).fill('eventi');
    await expect(list(page)).toBeVisible();
    await box(page).press('ArrowDown');
    const first = await box(page).getAttribute('aria-activedescendant');
    expect(first).toBeTruthy();
    await expect(page.locator(`[id="${first}"]`)).toHaveAttribute('aria-selected', 'true');
    await box(page).press('ArrowDown');
    const second = await box(page).getAttribute('aria-activedescendant');
    expect(second).toBeTruthy();
    expect(second).not.toBe(first);
    await box(page).press('ArrowUp');
    await expect(box(page)).toHaveAttribute('aria-activedescendant', first!);
    await box(page).press('Escape');
    await expect(list(page)).toBeHidden();
    await expect(box(page)).toHaveValue('');
    await expect(box(page)).toHaveAttribute('aria-expanded', 'false');
  });

  test('nessun risultato: messaggio e pulsante Vai alle Impostazioni', async ({ page }) => {
    await openGallery(page);
    await box(page).fill('zzzz');
    const section = page.getByTestId('search');
    await expect(section.getByText('Nessuna funzione trovata per «zzzz»')).toBeVisible();
    await section.getByRole('button', { name: 'Vai alle Impostazioni' }).click();
    await expect(section).toContainText('scelta: impostazioni');
  });

  test('Ctrl+K porta il focus sulla casella', async ({ page }) => {
    await openGallery(page);
    await page.locator('body').click({ position: { x: 5, y: 5 } });
    await expect(box(page)).not.toBeFocused();
    await page.keyboard.press('Control+k');
    await expect(box(page)).toBeFocused();
  });

  test('clic su un risultato: "cassa" + clic su Cassa', async ({ page }) => {
    await openGallery(page);
    await box(page).fill('cassa');
    await list(page).getByRole('option', { name: /^Cassa/ }).first().click();
    await expect(page.getByTestId('search')).toContainText('scelta: cassa');
    await expect(page.getByTestId('search')).not.toContainText('scelta: cassa/');
  });
});

test.describe('Intestazione e guida della pagina', () => {
  test('"?" apre la guida di Cassa; Guida completa chiude e apre il manuale; Esc torna al "?"', async ({ page }) => {
    await openGallery(page);
    const section = page.getByTestId('header');
    await expect(section.getByRole('heading', { level: 1, name: 'Cassa' })).toBeVisible();
    const help = section.getByRole('button', { name: 'Guida della pagina' });
    await help.click();
    const dialog = page.getByRole('dialog', { name: 'Guida della pagina' });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByText(/Registra un incasso/).first()).toBeVisible();
    await dialog.getByRole('button', { name: 'Guida completa' }).click();
    await expect(dialog).toBeHidden();
    await expect(section).toContainText('manuale: 1');

    await help.click();
    await expect(dialog).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await expect(help).toBeFocused();
  });
});
