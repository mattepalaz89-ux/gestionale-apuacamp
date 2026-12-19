// Redesign tappa 2b-4 — pagina Oggi: riepilogo, avvisi con filtri, risolto e rimanda con "Annulla",
// risolti e rimandati, collegamenti, prossimi eventi e scadenze (finto Google Drive).
// SE UN TEST FALLISCE: un avviso, un filtro o un collegamento della pagina Oggi non funziona più come prima.
// Correggi la modifica, non il test.
import { expect, test, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { login, openApp, setDriveDb, waitDriveLoaded } from './helpers';

const PHONE = { width: 390, height: 844 };

const overview = (p: Page) => p.getByTestId('today-overview');
const alerts = (p: Page) =>
  overview(p).locator('section').filter({ has: p.getByRole('heading', { name: 'Avvisi', exact: true }) });
const block = (p: Page, title: string) =>
  overview(p).locator('section').filter({ has: p.getByRole('heading', { name: title, exact: true }) });
const pageTitle = (p: Page, title: string) => p.getByRole('heading', { level: 1, name: title, exact: true });
const nav = (p: Page) => p.getByRole('navigation', { name: 'Navigazione principale' });
const row = (p: Page, title: RegExp) => alerts(p).getByRole('button', { name: title });
const toast = (p: Page, text: string | RegExp) => p.getByRole('status').filter({ hasText: text });

/** Data locale fra `days` giorni, come la scrive il campo data (AAAA-MM-GG). */
const plusIso = (days: number) => {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

/** Dati di prova: due eventi in arrivo e uno passato, un saldo da incassare, una soglia superata, una scadenza manuale. */
async function startOnToday(page: Page) {
  await openApp(page);
  await setDriveDb(page, (db) => {
    const plus = (n: number) => {
      const d = new Date();
      d.setDate(d.getDate() + n);
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    };
    const event = (id: string, name: string, days: number) => ({
      id, name, category: 'rifugio', date: plus(days), location: 'Rifugio', memberPrice: 100, nonMemberPrice: 110, status: 'aperto',
    });
    db.events = [event('ev-a', 'Uscita al rifugio', 3), event('ev-b', 'Gita al lago', 10), event('ev-old', 'Uscita passata', -20)];
    db.bookings = [
      {
        id: 'bk-1', eventId: 'ev-a', eventName: 'Uscita al rifugio', childName: 'Zeno Nuovissimo', parentName: 'Ada Nuovissimo',
        confirmed: true, depositAmount: 20, balanceAmount: 80, isDepositPaid: true, isBalancePaid: false, totalPrice: 100,
        annualCardValid: false, extraInsurancePaid: false, paymentMethod: 'Bonifico',
      },
    ];
    db.staff = [{ id: 'st-1', name: 'Anna Bianchi', role: 'Istruttrice', otherAssociationsCompensation: 5200 }];
    db.profile.customDeadlines = [
      {
        id: 'cd-1', title: 'Domanda bando Sport e Natura', description: 'Preparare gli allegati', dueDate: plus(5),
        category: 'bandi_contributi', recurrenceLabel: 'Bando',
      },
    ];
  });
  await login(page);
  await waitDriveLoaded(page);
  await nav(page).getByRole('button', { name: /^Oggi/ }).click();
  await expect(pageTitle(page, 'Oggi')).toBeVisible();
  await expect(overview(page)).toBeVisible();
}

async function expectNoAxeViolations(page: Page, selector: string) {
  const results = await new AxeBuilder({ page })
    .include(selector)
    .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
    .analyze();
  expect(results.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)).toEqual([]);
}

test.describe('Oggi (computer)', () => {
  test('riepilogo: urgenti, saldi da incassare e saldo di cassa', async ({ page }) => {
    await startOnToday(page);
    const summary = page.getByRole('region', { name: 'Riepilogo di oggi' });
    await expect(summary).toContainText(/Urgenti\s*4\s*da sistemare subito/);
    await expect(summary).toContainText(/Da controllare\s*0/);
    await expect(summary).toContainText(/Saldi da incassare\s*80,00\s€\s*1 iscrizione/);
    await expect(summary).toContainText(/In cassa\s*0,00\s€/);
  });

  test('filtri con i numeri: una categoria, poi Tutti', async ({ page }) => {
    await startOnToday(page);
    const list = alerts(page);
    await expect(list.locator('#tab-notif-ALL')).toHaveText('Tutti (4)');
    await expect(list.locator('#tab-notif-staff_soglie')).toHaveText('Soglie collaboratori (1)');
    await expect(list.locator('#tab-notif-email_non_inviate')).toHaveCount(0);
    await expect(list.getByRole('button', { expanded: false })).toHaveCount(4);

    await list.locator('#tab-notif-staff_soglie').click();
    await expect(list.locator('#tab-notif-staff_soglie')).toHaveAttribute('aria-pressed', 'true');
    await expect(list.getByRole('button', { expanded: false })).toHaveCount(1);
    await expect(row(page, /Anna Bianchi/)).toBeVisible();

    await list.locator('#tab-notif-ALL').click();
    await expect(list.getByRole('button', { expanded: false })).toHaveCount(4);
  });

  test('segna risolto con nota, Annulla, archivio e Riapri', async ({ page }) => {
    await startOnToday(page);
    const list = alerts(page);
    const resolve = async () => {
      await row(page, /Saldo evento da incassare/).click();
      await list.getByRole('button', { name: 'Segna risolto' }).click();
      await list.getByLabel('Nota (facoltativa)').fill('Bonifico arrivato');
      await list.getByRole('button', { name: 'Conferma risolto' }).click();
    };

    await resolve();
    await expect(row(page, /Saldo evento da incassare/)).toHaveCount(0);
    await expect(list.locator('#tab-notif-ALL')).toHaveText('Tutti (3)');
    await toast(page, 'Avviso segnato come risolto').getByRole('button', { name: 'Annulla' }).click();
    await expect(row(page, /Saldo evento da incassare/)).toBeVisible();
    await expect(list.locator('#tab-notif-ALL')).toHaveText('Tutti (4)');

    await resolve();
    await list.locator('#tab-notif-resolved-archive').click();
    const archive = list.getByRole('list', { name: 'Risolti e rimandati' });
    await expect(archive).toContainText(/Risolto\s*Saldo evento da incassare .* Zeno Nuovissimo/);
    await expect(archive).toContainText('Nota: Bonifico arrivato');
    await archive.getByRole('button', { name: 'Riapri' }).click();
    await expect(toast(page, 'Avviso riaperto')).toBeVisible();
    await expect(list.locator('#tab-notif-resolved-archive')).toHaveText('Risolti e rimandati (0)');
    await list.locator('#tab-notif-ALL').click();
    await expect(row(page, /Saldo evento da incassare/)).toBeVisible();
  });

  test('rimanda di 15 giorni: sparisce e compare tra i rimandati', async ({ page }) => {
    await startOnToday(page);
    const list = alerts(page);
    await row(page, /Anna Bianchi/).click();
    await list.getByRole('button', { name: 'Rimanda', exact: true }).click();
    await expect(list.getByLabel(/Rimanda fino al/)).toHaveValue(plusIso(7));
    await list.getByRole('button', { name: '+15 giorni' }).click();
    await expect(list.getByLabel(/Rimanda fino al/)).toHaveValue(plusIso(15));
    await list.getByRole('button', { name: 'Rimanda a questa data' }).click();
    await expect(toast(page, `Avviso rimandato al ${plusIso(15)}`)).toBeVisible();
    await expect(row(page, /Anna Bianchi/)).toHaveCount(0);
    await list.locator('#tab-notif-resolved-archive').click();
    await expect(list.getByRole('list', { name: 'Risolti e rimandati' })).toContainText(
      `Rimandato al ${plusIso(15)}`,
    );
  });

  test('i collegamenti degli avvisi portano alla pagina giusta', async ({ page }) => {
    await startOnToday(page);
    const go = async (alert: RegExp, button: string, title: string) => {
      await row(page, alert).click();
      await alerts(page).getByRole('button', { name: button, exact: true }).click();
      await expect(pageTitle(page, title)).toBeVisible();
      await nav(page).getByRole('button', { name: /^Oggi/ }).click();
      await expect(overview(page)).toBeVisible();
    };
    await go(/Uscita al rifugio/, 'Vai a Eventi', 'Eventi e iscrizioni');
    await go(/Anna Bianchi/, 'Apri Staff e compensi', 'Staff e compensi');
    await go(/Domanda bando Sport e Natura/, 'Apri Scadenze', 'Scadenze');
  });

  test('prossimi eventi e prossime scadenze, con i loro pulsanti', async ({ page }) => {
    await startOnToday(page);
    const events = block(page, 'Prossimi eventi');
    await expect(events).toContainText(/Uscita al rifugio\s*.*tra 3 giorni · 1 iscritto\s*1 senza tessera valida/);
    await expect(events).toContainText(/Gita al lago\s*.*tra 10 giorni · 0 iscritti/);
    await expect(events).not.toContainText('Uscita passata');
    const deadlines = block(page, 'Prossime scadenze');
    await expect(deadlines.getByRole('listitem').first()).toContainText(/Domanda bando Sport e Natura.*Tra 5 giorni/);
    await expect(deadlines.getByRole('listitem')).toHaveCount(4);

    await deadlines.getByRole('button', { name: 'Tutte le scadenze' }).click();
    await expect(pageTitle(page, 'Scadenze')).toBeVisible();
    await expect(page.locator('#btn-open-add-custom-deadline')).toBeVisible();
    await nav(page).getByRole('button', { name: /^Oggi/ }).click();
    await block(page, 'Prossimi eventi').getByRole('button', { name: 'Apri Eventi' }).click();
    await expect(pageTitle(page, 'Eventi e iscrizioni')).toBeVisible();
  });

  test('ricerca "risolti" apre l\'archivio; Andamento non ha più il riquadro delle scadenze', async ({ page }) => {
    await startOnToday(page);
    await nav(page).getByRole('button', { name: /^Cassa/ }).click();
    await expect(pageTitle(page, 'Cassa')).toBeVisible();
    await page.getByRole('combobox', { name: 'Cerca una funzione' }).fill('risolti');
    await page.getByRole('option', { name: 'Avvisi risolti e rimandati Oggi' }).click();
    await expect(pageTitle(page, 'Oggi')).toBeVisible();
    await expect(page.locator('#tab-notif-resolved-archive')).toHaveAttribute('aria-pressed', 'true');
    await expect(alerts(page)).toContainText('Nessun avviso risolto o rimandato');

    await nav(page).getByRole('button', { name: /^Andamento/ }).click();
    await expect(page.getByTestId('trend-overview')).toBeVisible();
    await expect(page.locator('#btn-open-add-custom-deadline')).toHaveCount(0);
  });

  test('accessibilità della pagina con un avviso aperto (axe)', async ({ page }) => {
    await startOnToday(page);
    await row(page, /Anna Bianchi/).click();
    await alerts(page).getByRole('button', { name: 'Rimanda', exact: true }).click();
    await expectNoAxeViolations(page, '[data-testid="today-overview"]');
  });
});

test.describe('Oggi (telefono)', () => {
  test('schede in colonna, nessuno scorrimento orizzontale, un avviso si risolve', async ({ page }) => {
    await startOnToday(page);
    await page.setViewportSize(PHONE);
    await expect(overview(page)).toBeVisible();
    // Pacchetto E-1: tre specchietti sono pulsanti (senza titolo di sezione dentro): si prendono i riquadri.
    const tiles = page.getByRole('region', { name: 'Riepilogo di oggi' }).locator(':scope > *');
    const first = await tiles.nth(0).boundingBox();
    const second = await tiles.nth(1).boundingBox();
    expect(first && second && Math.abs(first.x - second.x) < 2 && second.y > first.y).toBeTruthy();

    await row(page, /Anna Bianchi/).click();
    await alerts(page).getByRole('button', { name: 'Segna risolto' }).click();
    await alerts(page).getByRole('button', { name: 'Conferma risolto' }).click();
    await expect(row(page, /Anna Bianchi/)).toHaveCount(0);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow).toBeLessThanOrEqual(0);
    await expectNoAxeViolations(page, '[data-testid="today-overview"]');
  });
});
