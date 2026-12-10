// Redesign tappa 2b-1 — Pagina Eventi nel nuovo stile (finto Google Drive).
// SE UN TEST FALLISCE: un comando dell'evento non si trova più, l'eliminazione non chiede conferma
// o la pagina non è accessibile o non entra nello schermo del telefono. Correggi la modifica, non il test.
import { expect, test, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { login, openApp, setDriveDb, waitDriveLoaded } from './helpers';

const PHONE = { width: 390, height: 844 };
const LONG_NAME = 'Campo estivo in tenda sulle Alpi Apuane con escursioni, laboratori e notte in rifugio 2027';

const header = (p: Page) => p.getByTestId('events-header');
const chooser = (p: Page) => p.getByRole('group', { name: 'Scegli evento' });
const driveEvents = (p: Page): Promise<{ id: string; name: string }[]> =>
  p.evaluate(() => JSON.parse((window as any).__drive.content).events || []);

interface SeedOptions {
  events?: number;
  firstName?: string;
  withForm?: boolean;
}

/** Apre l'app con N eventi (il primo con un iscritto) e va in Eventi. */
async function startOnEvents(page: Page, { events = 2, firstName = 'Uscita al rifugio', withForm = false }: SeedOptions = {}) {
  await openApp(page);
  await setDriveDb(
    page,
    new Function(
      'db',
      `db.events = ${JSON.stringify(
        Array.from({ length: events }, (_, i) => ({
          id: `ev-${i + 1}`,
          name: i === 0 ? firstName : `Campo estivo ${i + 1}`,
          category: 'rifugio',
          date: '2027-05-15',
          location: 'Rifugio',
          memberPrice: 100,
          nonMemberPrice: 120,
          status: 'aperto',
          ...(withForm && i === 0 ? { googleFormUrl: 'https://forms.example.org/modulo' } : {}),
        })),
      )};
      db.bookings = ${JSON.stringify(
        events > 0
          ? [
              {
                id: 'bk-1', eventId: 'ev-1', eventName: firstName, childName: 'Zeno Prova', parentName: 'Ada Prova',
                confirmed: true, depositAmount: 0, balanceAmount: 100, isDepositPaid: false, isBalancePaid: false,
                totalPrice: 100, annualCardValid: false, extraInsurancePaid: false, paymentMethod: 'Bonifico',
              },
            ]
          : [],
      )};`,
    ) as (db: any) => void,
  );
  await login(page);
  await waitDriveLoaded(page);
  await page.getByRole('button', { name: 'Eventi e iscrizioni' }).first().click();
  await expect(header(page)).toBeVisible();
}

async function expectNoAxeViolations(page: Page, selector: string) {
  const results = await new AxeBuilder({ page })
    .include(selector)
    .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
    .analyze();
  expect(results.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)).toEqual([]);
}

test.describe('Testata di Eventi (computer)', () => {
  test('scegliendo il secondo evento cambia il titolo', async ({ page }) => {
    await startOnEvents(page);
    await expect(header(page).getByRole('heading', { level: 2 })).toHaveText('Uscita al rifugio');
    await expect(chooser(page).getByRole('button', { name: 'Uscita al rifugio 1' })).toHaveAttribute('aria-pressed', 'true');
    await chooser(page).getByRole('button', { name: 'Campo estivo 2 0' }).click();
    await expect(header(page).getByRole('heading', { level: 2 })).toHaveText('Campo estivo 2');
    await expect(chooser(page).getByRole('button', { name: 'Campo estivo 2 0' })).toHaveAttribute('aria-pressed', 'true');
  });

  test('il menu "Altro" ha tutti i comandi dell\'evento', async ({ page }) => {
    await startOnEvents(page);
    await header(page).getByRole('button', { name: 'Altro' }).click();
    await expect(page.getByRole('menuitem')).toHaveText([
      'Modifica evento',
      'Scarica modello Excel',
      'Importa iscritti da Excel',
      'Salva foglio su Drive',
      'Crea o modifica Modulo Google',
      'Sincronizza risposte del modulo',
      'Elimina evento',
    ]);
  });

  test('con un Modulo Google c\'è anche "Apri Modulo Google"', async ({ page }) => {
    await startOnEvents(page, { withForm: true });
    await header(page).getByRole('button', { name: 'Altro' }).click();
    await expect(page.getByRole('menuitem', { name: 'Apri Modulo Google' })).toBeVisible();
    await expect(page.getByRole('menuitem')).toHaveCount(8);
  });

  test('"Elimina evento" chiede conferma; Annulla non elimina, la conferma sì', async ({ page }) => {
    await startOnEvents(page);
    const dialog = page.getByRole('dialog', { name: 'Eliminare Uscita al rifugio?' });

    await header(page).getByRole('button', { name: 'Altro' }).click();
    await page.getByRole('menuitem', { name: 'Elimina evento' }).click();
    await expect(dialog).toBeVisible();
    await expect(dialog).toContainText('Verrà eliminata anche la sua iscrizione.');
    await dialog.getByRole('button', { name: 'Annulla' }).click();
    await expect(dialog).toBeHidden();
    await expect(chooser(page).getByRole('button', { name: 'Uscita al rifugio 1' })).toBeVisible();

    await header(page).getByRole('button', { name: 'Altro' }).click();
    await page.getByRole('menuitem', { name: 'Elimina evento' }).click();
    await dialog.getByRole('button', { name: 'Elimina evento' }).click();
    await expect(chooser(page).getByRole('button', { name: /^Uscita al rifugio/ })).toHaveCount(0);
    await expect.poll(async () => (await driveEvents(page)).map((e) => e.id), { timeout: 15_000 }).toEqual(['ev-2']);
  });

  test('senza eventi: "Crea evento" apre il modulo', async ({ page }) => {
    await startOnEvents(page, { events: 0 });
    await expect(header(page)).toContainText('Nessun evento');
    await expect(page.locator('#btn-events-add-participant')).toHaveCount(0);
    await header(page).getByRole('button', { name: 'Crea evento' }).click();
    await expect(page.locator('form').filter({ hasText: /Crea Evento/ })).toBeVisible();
  });

  test('accessibilità della testata (axe)', async ({ page }) => {
    await startOnEvents(page);
    await expectNoAxeViolations(page, '[data-testid="events-header"]');
  });
});

test.describe('Testata di Eventi (telefono)', () => {
  // Si entra da computer (il pulsante di accesso sta nella barra laterale), poi si passa a 390 px.
  test('accessibilità della testata (axe)', async ({ page }) => {
    await startOnEvents(page);
    await page.setViewportSize(PHONE);
    await expectNoAxeViolations(page, '[data-testid="events-header"]');
  });

  test('con un nome lunghissimo la pagina non scorre in orizzontale', async ({ page }) => {
    await startOnEvents(page, { firstName: LONG_NAME });
    await page.setViewportSize(PHONE);
    await expect(header(page).getByRole('heading', { level: 2 })).toHaveText(LONG_NAME);
    const width = await page.evaluate(() => document.documentElement.scrollWidth);
    expect(width).toBeLessThanOrEqual(PHONE.width);
  });
});
