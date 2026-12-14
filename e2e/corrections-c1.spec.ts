// Patch C-1 (correzioni chieste il 14/12/2026): tessere da saldare, ultimi movimenti, ricerca del socio
// scrivendo in «Aggiungi iscritto», date come 15/05/2027 (finto Google Drive).
// SE UN TEST FALLISCE: una di queste correzioni non funziona più. Correggi la modifica, non il test.
import { expect, test, type Page } from '@playwright/test';
import { login, openApp, setDriveDb, waitDriveLoaded } from './helpers';

const nav = (p: Page) => p.getByRole('navigation', { name: 'Navigazione principale' });
const pageTitle = (p: Page, title: string) => p.getByRole('heading', { level: 1, name: title, exact: true });

const shift = (days: number) => {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d;
};
const iso = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const shown = (d: Date) =>
  `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;

/**
 * Un evento in arrivo e uno concluso (fra 150 e 140 giorni fa). Soci:
 * m0 tessera scaduta 200 giorni fa, iscritto all'evento concluso → da saldare (non era coperto);
 * m1 tessera scaduta 100 giorni fa, iscritto all'evento concluso → NO (allora era valida);
 * m2 quota non pagata, iscritto all'evento in arrivo → da saldare;
 * m3 tessera scaduta 10 giorni fa, nello staff dell'evento in arrivo → da saldare;
 * m4 tessera scaduta, nessun evento → NO.
 */
async function seedCards(page: Page) {
  await setDriveDb(
    page,
    new Function(
      'db',
      `
      const ev = (id, name, date, endDate) => ({ id, name, category: 'rifugio', date, endDate, location: 'Rifugio', memberPrice: 100, nonMemberPrice: 120, status: 'aperto' });
      db.events = [ev('ev-next', 'Uscita in arrivo', '${iso(shift(20))}', ''), ev('ev-past', 'Campo passato', '${iso(shift(-150))}', '${iso(shift(-140))}')];
      const bk = (id, eventId, eventName, memberId, childName) => ({ id, eventId, eventName, memberId, childName, parentName: 'Genitore', confirmed: true, depositAmount: 0, balanceAmount: 0, isDepositPaid: true, isBalancePaid: true, totalPrice: 100, annualCardValid: true, extraInsurancePaid: false, paymentMethod: 'Bonifico' });
      db.bookings = [bk('b0', 'ev-past', 'Campo passato', 'm0', 'Socio 0'), bk('b1', 'ev-past', 'Campo passato', 'm1', 'Socio 1'), bk('b2', 'ev-next', 'Uscita in arrivo', 'm2', 'Socio 2')];
      db.members[0].expiryDate = '${iso(shift(-200))}';
      db.members[1].expiryDate = '${iso(shift(-100))}';
      db.members[2].isPaid = false;
      db.members[3].expiryDate = '${iso(shift(-10))}';
      db.members[4].expiryDate = '${iso(shift(-10))}';
      db.staff = [{ id: 'st-3', name: 'Socio 3', role: 'Educatore' }];
      db.transactions = [{ id: 'tx-st', date: '${iso(shift(-5))}', category: 'Staff', method: 'Bonifico', income: null, expense: 50, description: 'Compenso Socio 3', staffId: 'st-3', relatedEventId: 'ev-next' }];
      `,
    ) as (db: unknown) => void,
  );
}

test.describe('Patch C-1', () => {
  test('tessere da saldare: solo chi partecipa a un evento non concluso o non era coperto (Andamento e Tessere)', async ({
    page,
  }) => {
    await openApp(page);
    await seedCards(page);
    await login(page);
    await waitDriveLoaded(page);
    await expect(pageTitle(page, 'Andamento')).toBeVisible();
    await expect(page.getByRole('region', { name: 'Riepilogo dei conti' })).toContainText(
      /0 saldi di eventi · 3 tessere da saldare/,
    );
    await nav(page)
      .getByRole('button', { name: /^Tessere e rinnovi/ })
      .click();
    await expect(page.getByTestId('cards-summary')).toContainText(/Iscritti alle attività da rinnovare\s*3/);
  });

  test('Oggi: avviso della tessera con la data come gg/mm/aaaa', async ({ page }) => {
    await openApp(page);
    await seedCards(page);
    await login(page);
    await waitDriveLoaded(page);
    await nav(page).getByRole('button', { name: /^Oggi/ }).click();
    const overview = page.getByTestId('today-overview');
    await expect(overview).toContainText('Socio 3');
    await expect(overview).toContainText(shown(shift(-10)));
    await expect(overview).not.toContainText(iso(shift(-10)));
    // Socio 1 era coperto durante il campo concluso: nessun avviso.
    await expect(overview).not.toContainText(/Rinnovo Tessera[^\n]*Socio 1\b/);
  });

  test('Ultimi movimenti: nell’anno in corso niente movimenti con data futura', async ({ page }) => {
    await openApp(page);
    const year = new Date().getFullYear();
    await setDriveDb(
      page,
      new Function(
        'db',
        `
        db.profile.activeYear = ${year};
        const tx = (id, date, description) => ({ id, date, description, category: 'Evento', method: 'Bonifico', income: 10, expense: null });
        db.transactions = [tx('t-future', '${iso(shift(2))}', 'Incasso con data futura'), tx('t-past', '${iso(shift(-1))}', 'Incasso di ieri')];
        `,
      ) as (db: unknown) => void,
    );
    await login(page);
    await waitDriveLoaded(page);
    const recent = page
      .getByTestId('trend-overview')
      .locator('section, div.rounded-card')
      .filter({ has: page.getByRole('heading', { name: 'Ultimi movimenti' }) })
      .first();
    // Se ieri era l'anno scorso (1° gennaio), il riquadro è vuoto: va bene lo stesso, conta che manchi il futuro.
    if (shift(-1).getFullYear() === year) await expect(recent).toContainText('Incasso di ieri');
    await expect(recent).not.toContainText('Incasso con data futura');
  });

  test('Aggiungi iscritto: si scrive il nome e si sceglie con la tastiera', async ({ page }) => {
    await openApp(page);
    await setDriveDb(
      page,
      new Function(
        'db',
        `db.events = [{ id: 'ev-1', name: 'Uscita al rifugio', category: 'rifugio', date: '${iso(shift(20))}', location: 'Rifugio', memberPrice: 100, nonMemberPrice: 120, status: 'aperto' }]; db.bookings = [];`,
      ) as (db: unknown) => void,
    );
    await login(page);
    await waitDriveLoaded(page);
    await page.getByRole('button', { name: 'Eventi e iscrizioni' }).first().click();
    await page.locator('#btn-events-add-participant').click();
    const form = page.getByRole('dialog', { name: 'Aggiungi iscritto' });
    const search = form.getByRole('combobox', { name: 'Socio in anagrafica' });
    const options = form.getByRole('listbox', { name: 'Soci trovati', includeHidden: true }).getByRole('option');

    await search.fill('socio 12');
    await expect(options).toHaveCount(8);
    await expect(options.first()).toHaveText(/^Socio 12 ·/);
    await search.press('ArrowDown');
    await search.press('Enter');
    await expect(form.getByLabel('Nome del partecipante')).toHaveValue('Socio 120');
    await expect(options).toHaveCount(0);

    await form.getByRole('button', { name: 'Togli il socio scelto' }).click();
    await expect(search).toHaveValue('');
    await expect(search).toBeFocused();
    await search.fill('nessuno con questo nome');
    await expect(form).toContainText('Nessun socio trovato');
    await search.press('Escape');
    await expect(form.getByText('Nessun socio trovato')).toBeHidden();
  });
});
